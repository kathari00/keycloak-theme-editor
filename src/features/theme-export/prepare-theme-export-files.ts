import type { LocalizedContentOverrides } from '../editor/stores/types'
import type { ThemeDocument } from '../theme-document'
import type { DirectoryWriteParams, EditorCssContext, ThemeEditorMetadata } from './types'
import { frameworkCustomCssPath, isFrameworkCustomCssFile, isQuickStartCssFile } from '../editor/lib/css-files'
import { sanitizeThemeCssSourceForEditor } from '../editor/lib/css-source-sanitizer'
import { frameworkColorSchemeScriptLine } from '../editor/lib/framework-bindings/color-scheme'
import { buildFrameworkThemeProperties, NATIVE_BINDING } from '../editor/lib/framework-bindings/types'
import { getLayoutBinding } from '../editor/lib/layouts/registry'
import {
  DEFAULT_DATA_PROTECTION_LABEL,
  DEFAULT_IMPRINT_LABEL,
} from '../editor/stores/preset-store'
import { DEFAULT_LOCALE_TAG } from '../i18n/locale-catalog'
import { usesLoginBackgroundToken } from '../keycloak-theme/background-token'
import {
  THEME_MESSAGES_EN_PATH,
  THEME_PROPERTIES_PATH,
  THEME_QUICK_START_CSS_PATH,
  THEME_STYLES_CSS_PATH,
  themeLoginPath,
  themeMessagesLocalePath,
} from '../keycloak-theme/paths'
import { getThemeCssStructuredCached } from '../presets/queries'
import { getThemeQuickStartCssPath } from '../presets/theme-paths'
import { normalizeExternalLegalLinkUrl } from '../preview/lib/legal-link-url'
import {
  themeDocumentToExportLocaleMessages,
  themeDocumentToExportLocales,
  themeDocumentToExportQuickSettingsByMode,
} from '../theme-document/export-projection'
import {
  assembleExportPayload,
  buildModeAwareQuickStartCssParts,
  extractCssImports,
  fetchCustomFtlFiles,
  fetchFooterFtl,
  fetchTemplateFtl,
  filterLocalCssFiles,
  mergeCssImports,
  stripDataKcStateAttributes,
} from './css-export-utils'
import { fetchThemeCssImages } from './theme-css-resources'

export interface PrepareThemeExportFilesParams {
  themeDocument: ThemeDocument
  themeName: string
}

/** Build export CSS files from the editor's individual file map. */
export function buildExportCssFiles(
  editorFiles: Record<string, string>,
  topLevelImportsCss: string,
  payloadCssWithoutImports: string,
): Record<string, string> {
  const paths = Object.keys(editorFiles).filter(path => !isQuickStartCssFile(path) && !isFrameworkCustomCssFile(path))
  if (paths.length === 0) {
    return {}
  }
  const targetPath = paths[0]

  const result: Record<string, string> = {}
  for (let i = 0; i < paths.length; i++) {
    if (paths[i] === targetPath) {
      // The first user CSS file gets the generated CSS; quick-start.css is exported separately.
      result[paths[i]] = [
        topLevelImportsCss,
        payloadCssWithoutImports,
      ].filter(Boolean).join('\n\n')
    }
    else {
      result[paths[i]] = editorFiles[paths[i]]
    }
  }
  return result
}

function escapeJavaPropertiesValue(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/\n/g, '\\n')
}

/** Upsert a `key=value` line, replacing an existing entry in place. */
export function upsertPropertiesLine(content: string, key: string, value: string): string {
  const escaped = escapeJavaPropertiesValue(value.trim())
  const propertyLine = `${key}=${escaped}`
  const escapedKey = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  // Match a single logical line: whitespace before the key must not span newlines.
  const propertyPattern = new RegExp(`^[^\\S\\r\\n]*${escapedKey}[^\\S\\r\\n]*=.*$`, 'm')

  if (propertyPattern.test(content)) {
    return content.replace(propertyPattern, propertyLine)
  }

  const suffix = !content || content.endsWith('\n') ? '' : '\n'
  return `${content}${suffix}${propertyLine}\n`
}

function withMessageLine(messagesContent: string, key: string, value: string): string {
  return upsertPropertiesLine(messagesContent, key, value)
}

/** Writes the key only when the value is non-blank, so blank stays "not translated". */
function withOptionalMessageLine(messagesContent: string, key: string, value: string | undefined): string {
  const normalized = (value ?? '').trim()
  return normalized ? withMessageLine(messagesContent, key, normalized) : messagesContent
}

function withLegalLinkMessages(messagesContent: string, imprintUrl: string, dataProtectionUrl: string): string {
  const withImprint = withMessageLine(messagesContent, 'imprintUrl', imprintUrl)
  return withMessageLine(withImprint, 'dataProtectionUrl', dataProtectionUrl)
}

function withLegalLinkLabels(messagesContent: string, imprintLabel: string, dataProtectionLabel: string): string {
  let result = messagesContent
  result = withMessageLine(result, 'imprintLabel', imprintLabel.trim() || DEFAULT_IMPRINT_LABEL)
  result = withMessageLine(result, 'dataProtectionLabel', dataProtectionLabel.trim() || DEFAULT_DATA_PROTECTION_LABEL)
  return result
}

export function buildOverriddenMessages(params: {
  baseMessagesContent: string
  infoMessage: string
  imprintUrl: string
  dataProtectionUrl: string
  imprintLabel?: string
  dataProtectionLabel?: string
}): string {
  const withInfo = withOptionalMessageLine(params.baseMessagesContent, 'infoMessage', params.infoMessage)
  const withLegalLinks = withLegalLinkMessages(withInfo, params.imprintUrl, params.dataProtectionUrl)
  return withLegalLinkLabels(
    withLegalLinks,
    params.imprintLabel ?? DEFAULT_IMPRINT_LABEL,
    params.dataProtectionLabel ?? DEFAULT_DATA_PROTECTION_LABEL,
  )
}

/** Only the keys this theme actually translates; blank ones are omitted so Keycloak falls back to English. */
export function buildLocaleOverrideMessages(params: {
  baseMessagesContent: string
  overrides: LocalizedContentOverrides
}): string {
  let result = params.baseMessagesContent
  for (const [messageKey, value] of Object.entries(params.overrides)) {
    result = withOptionalMessageLine(result, messageKey, value)
  }
  return result
}

/** Writing `locales=` narrows the theme's list, so only do it once languages are actually enabled. */
export function withDeclaredLocales(properties: string, locales: string[]): string {
  if (locales.length <= 1) {
    return properties
  }
  return upsertPropertiesLine(properties, 'locales', locales.join(','))
}

async function extractEditorCssContext(themeDocument: ThemeDocument, quickStartSharedCss: string): Promise<EditorCssContext> {
  // A framework binding is meant to replace the preset's own hand-authored design (which can run
  // into the thousands of lines for `custom`) with the framework's actual look, not layer under
  // it — so skip the theme's own stylesheet entirely once a framework is active.
  if (themeDocument.frameworkId !== 'native') {
    return {
      presetCss: '',
      colorPresetCss: quickStartSharedCss,
    }
  }

  let presetCss = sanitizeThemeCssSourceForEditor(themeDocument.stylesCss)

  if (themeDocument.themeId && !presetCss.trim()) {
    const baselineThemeCss = (await getThemeCssStructuredCached(themeDocument.themeId).catch(() => ({ stylesCss: '' }))).stylesCss
    presetCss = sanitizeThemeCssSourceForEditor((baselineThemeCss || '').trim())
  }

  return {
    presetCss,
    colorPresetCss: quickStartSharedCss,
  }
}

/** One bundle per enabled locale; a missing source bundle is fine, inheritance covers the rest. */
async function buildLocaleMessageFiles(params: {
  themeId: string
  isPresetTheme: boolean
  localeOverrides: Record<string, LocalizedContentOverrides>
}): Promise<Record<string, string>> {
  const entries = Object.entries(params.localeOverrides)
  if (entries.length === 0) {
    return {}
  }

  const files = await Promise.all(entries.map(async ([tag, overrides]) => {
    const baseMessagesContent = params.isPresetTheme
      ? await fetchOptionalThemeText(themeLoginPath(params.themeId, themeMessagesLocalePath(tag)))
      : ''
    return [tag, buildLocaleOverrideMessages({ baseMessagesContent, overrides })] as const
  }))

  return Object.fromEntries(files)
}

export async function fetchOptionalThemeText(path: string): Promise<string> {
  try {
    const response = await fetch(path)
    return response.ok ? await response.text() : ''
  }
  catch {
    return ''
  }
}

export async function prepareThemeExportFiles(
  params: PrepareThemeExportFilesParams,
): Promise<DirectoryWriteParams> {
  const { themeDocument, themeName } = params
  const resolvedThemeId = themeDocument.themeId
  const { isPresetTheme } = themeDocument
  const {
    infoMessage,
    imprintUrl,
    dataProtectionUrl,
    imprintLabel,
    dataProtectionLabel,
  } = themeDocument.quickSettings
  const exportImprintUrl = normalizeExternalLegalLinkUrl(imprintUrl)
  const exportDataProtectionUrl = normalizeExternalLegalLinkUrl(dataProtectionUrl)
  const themeQuickStartCssPath = getThemeQuickStartCssPath(resolvedThemeId)
  const exportLocales = themeDocumentToExportLocales(themeDocument)
  const localeOverrides = themeDocumentToExportLocaleMessages(themeDocument)

  const [templateFtl, footerFtl, themeQuickStartCssResponse, propertiesResponse, messagesResponse] = await Promise.all([
    isPresetTheme ? fetchTemplateFtl(resolvedThemeId) : Promise.resolve(''),
    isPresetTheme ? fetchFooterFtl(resolvedThemeId) : Promise.resolve(null),
    fetch(themeQuickStartCssPath),
    fetch(themeLoginPath(resolvedThemeId, THEME_PROPERTIES_PATH)),
    isPresetTheme ? fetch(themeLoginPath(resolvedThemeId, THEME_MESSAGES_EN_PATH)) : Promise.resolve(null),
  ])
  if (!propertiesResponse.ok) {
    throw new Error(`Failed to load theme.properties for "${resolvedThemeId}" (${propertiesResponse.status})`)
  }

  const properties = withDeclaredLocales(await propertiesResponse.text(), exportLocales)
  const baseMessagesContent = messagesResponse?.ok
    ? await messagesResponse.text()
    : ''

  const messagesContentWithoutEnglishOverrides = buildOverriddenMessages({
    baseMessagesContent,
    infoMessage,
    imprintUrl: exportImprintUrl,
    dataProtectionUrl: exportDataProtectionUrl,
    imprintLabel,
    dataProtectionLabel,
  })
  const englishOverrides = themeDocument.quickStartContentByLocale[DEFAULT_LOCALE_TAG]
  const messagesContent = englishOverrides
    ? buildLocaleOverrideMessages({ baseMessagesContent: messagesContentWithoutEnglishOverrides, overrides: englishOverrides })
    : messagesContentWithoutEnglishOverrides

  const localeMessages = await buildLocaleMessageFiles({
    themeId: resolvedThemeId,
    isPresetTheme,
    localeOverrides,
  })

  const editorMetadata: ThemeEditorMetadata = {
    sourceThemeId: resolvedThemeId,
    ...(themeDocument.frameworkId !== 'native' ? { frameworkId: themeDocument.frameworkId } : {}),
    ...(themeDocument.frameworkId === 'bootstrap' ? { bootstrapVariantId: themeDocument.bootstrapVariantId } : {}),
    ...(themeDocument.layoutId !== 'card' ? { layoutId: themeDocument.layoutId } : {}),
  }

  if (!isPresetTheme) {
    const [localFiles, customFtlFiles] = await Promise.all([
      filterLocalCssFiles(resolvedThemeId, themeDocument.stylesCssFiles),
      fetchCustomFtlFiles(resolvedThemeId),
    ])
    const localStylesCss = Object.values(localFiles).filter(Boolean).join('\n\n')
    const sanitizedCustomFtls = Object.fromEntries(
      Object.entries(customFtlFiles).map(([name, content]) => [name, stripDataKcStateAttributes(content)]),
    )
    return {
      themeName,
      properties,
      templateFtl: '',
      footerFtl: null,
      customFtlFiles: Object.keys(sanitizedCustomFtls).length > 0 ? sanitizedCustomFtls : undefined,
      quickStartCss: '',
      stylesCss: sanitizeThemeCssSourceForEditor(localStylesCss),
      stylesCssFiles: Object.keys(localFiles).length > 1 ? localFiles : undefined,
      messagesContent,
      localeMessages,
      payload: assembleExportPayload({
        sourceCss: sanitizeThemeCssSourceForEditor(localStylesCss),
        appliedAssets: {},
        uploadedAssets: [],
        editorCssContext: { presetCss: '', colorPresetCss: '' },
      }),
      editorMetadata,
    }
  }

  // Dynamic import: `registry.ts` pulls in `bootstrap.ts`'s Vite-only `?raw` CSS imports, which
  // `tsx` (used by `tools/build-theme-fixture.ts`, a caller of this pipeline) can't load. Skipping
  // the import entirely for the 'native' case keeps that Node-executed path working.
  // Neither load depends on the other's result, so run them concurrently, and overlap them with
  // the quick-start CSS fetch below.
  const frameworkAndLayoutBindings = Promise.all([
    themeDocument.frameworkId === 'native'
      ? Promise.resolve(NATIVE_BINDING)
      : import('../editor/lib/framework-bindings/registry').then(({ loadFrameworkBinding }) =>
          loadFrameworkBinding(themeDocument.frameworkId, themeDocument.bootstrapVariantId),
        ),
    // Additive, not "replace not layer" like the framework binding above - layout is structural
    // (grid/flex placement), not a full design swap, so it layers on top of whichever style is active.
    getLayoutBinding(themeDocument.layoutId),
  ])

  const sourceThemeQuickStartCss = themeDocument.quickStartCss.trim() || (themeQuickStartCssResponse.ok
    && !themeQuickStartCssResponse.headers.get('Content-Type')?.startsWith('text/html')
    ? (await themeQuickStartCssResponse.text()).trim()
    : '')
  const exportQuickSettingsByMode = themeDocumentToExportQuickSettingsByMode(themeDocument, sourceThemeQuickStartCss, {
    imprintUrl: exportImprintUrl,
    dataProtectionUrl: exportDataProtectionUrl,
  })
  const [frameworkBinding, layoutBinding] = await frameworkAndLayoutBindings
  const frameworkFontFamily = frameworkBinding.defaults?.fontFamily
  if (frameworkFontFamily) {
    for (const modeSettings of Object.values(exportQuickSettingsByMode)) {
      if (!modeSettings.colorPresetFontFamily || modeSettings.colorPresetFontFamily === 'custom') {
        modeSettings.colorPresetFontFamily = frameworkFontFamily
      }
    }
  }
  const editorCss = await extractEditorCssContext(themeDocument, '')
  const independentBackground = usesLoginBackgroundToken(editorCss.presetCss)
  const isV3 = resolvedThemeId === 'v3'
  const quickStartCssParts = buildModeAwareQuickStartCssParts(exportQuickSettingsByMode, Boolean(themeDocument.assets.appliedAssets.logo), {
    independentBackground,
    preserveNativeShapeDefaults: isV3,
  })
  editorCss.colorPresetCss = quickStartCssParts.sharedCss
  const payload = assembleExportPayload({
    sourceCss: editorCss.presetCss,
    appliedAssets: themeDocument.assets.appliedAssets,
    uploadedAssets: themeDocument.assets.uploadedAssets,
    editorCssContext: editorCss,
    assetResolutionCss: quickStartCssParts.variablesCss,
    independentBackground,
  })
  const payloadCssParts = extractCssImports(payload.generatedCss)

  const frameworkExportCss = themeDocument.frameworkId !== 'native'
    ? [frameworkBinding.frameworkCss, frameworkBinding.bindingCss].filter(Boolean).join('\n\n')
    : ''
  const frameworkCssParts = extractCssImports(frameworkExportCss)
  const topLevelImportsCss = mergeCssImports([...payloadCssParts.imports, ...frameworkCssParts.imports])
  const cssWithoutImportsForExport = [payloadCssParts.cssWithoutImports, frameworkCssParts.cssWithoutImports, layoutBinding.css].filter(Boolean).join('\n\n')
  let exportProperties = themeDocument.frameworkId !== 'native'
    ? buildFrameworkThemeProperties(properties, frameworkBinding)
    : properties
  // Keycloak's base template has no browser color-scheme listener. Keep inheriting its
  // markup and load the missing behavior through its supported scripts property.
  const colorModeScript = resolvedThemeId === 'base'
    ? `(() => {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    document.documentElement.classList.toggle('kcDarkModeClass', media.matches);
    ${frameworkColorSchemeScriptLine(frameworkBinding)}
    document.documentElement.style.colorScheme = media.matches ? 'dark' : 'light';
  };
  sync();
  media.addEventListener('change', sync);
})();`
    : undefined
  if (colorModeScript) {
    const scripts = exportProperties.match(/^scripts\s*=(.*)$/m)?.[1]?.trim().split(/\s+/).filter(Boolean) ?? []
    exportProperties = upsertPropertiesLine(exportProperties, 'scripts', [...new Set([...scripts, 'js/theme-color-mode.js'])].join(' '))
  }

  const combinedStylesCss = [
    topLevelImportsCss,
    cssWithoutImportsForExport,
  ].filter(Boolean).join('\n\n')

  const hasMultipleFiles = Object.keys(themeDocument.stylesCssFiles).length > 1
  let exportStylesCssFiles = hasMultipleFiles
    ? buildExportCssFiles(themeDocument.stylesCssFiles, topLevelImportsCss, cssWithoutImportsForExport)
    : undefined
  const customCssPath = frameworkCustomCssPath(themeDocument.frameworkId)
  if (customCssPath) {
    exportStylesCssFiles = {
      'css/styles.css': combinedStylesCss,
      [customCssPath]: sanitizeThemeCssSourceForEditor(themeDocument.stylesCssFiles[customCssPath] ?? ''),
    }
    exportProperties = upsertPropertiesLine(exportProperties, 'styles', `css/quick-start.css css/styles.css ${customCssPath}`)
  }

  const quickStartCss = [sourceThemeQuickStartCss, quickStartCssParts.variablesCss].filter(Boolean).join('\n\n')
  if (isV3 && quickStartCss) {
    const styles = exportProperties.match(/^styles\s*=(.*)$/m)?.[1]?.trim().split(/\s+/).filter(Boolean) ?? [THEME_STYLES_CSS_PATH]
    exportProperties = upsertPropertiesLine(exportProperties, 'styles', [...new Set([THEME_QUICK_START_CSS_PATH, ...styles])].join(' '))
  }
  const extraBlobs = isV3
    ? await fetchThemeCssImages(resolvedThemeId, exportStylesCssFiles ?? {
        [THEME_STYLES_CSS_PATH]: combinedStylesCss,
      })
    : undefined
  return {
    themeName,
    properties: exportProperties,
    ...(extraBlobs && Object.keys(extraBlobs).length ? { extraBlobs } : {}),
    replaceTemplateOverrides: true,
    colorModeScript,
    templateFtl: stripDataKcStateAttributes(templateFtl),
    footerFtl: footerFtl ? stripDataKcStateAttributes(footerFtl) : footerFtl,
    quickStartCss,
    stylesCss: combinedStylesCss,
    stylesCssFiles: exportStylesCssFiles,
    messagesContent,
    localeMessages,
    payload,
    editorMetadata,
  }
}
