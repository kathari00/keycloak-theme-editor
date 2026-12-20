import type { AppliedAssets, UploadedAsset } from '../assets/types'
import type { QuickStartCssOptions } from '../editor/lib/quick-start-css'
import type { QuickSettings } from '../editor/stores/types'
import type { EditorCssContext, ImportedQuickSettingsByMode, ThemeExportPayload } from './types'
import { parse } from 'css-tree'
import { collectDeclarationsBySelector } from '../../lib/css-ast'
import {
  generateExportAppliedCSS,
  generateExportFontCSS,
  generateExportImageCSS,
} from '../assets/font-css-generator'
import {
  buildGoogleFontsImportCSS,
  extractGoogleFontsFromCss,
  getGoogleFontFamilyFromId,
  normalizeGoogleFontFamily,
  toGoogleFontId,
} from '../assets/google-fonts'
import { NONE_ASSET_ID } from '../assets/types'
import {
  buildQuickStartNonVariableCss,
  buildQuickStartVariableMap,
  buildScopedQuickStartVariablesCss,

} from '../editor/lib/quick-start-css'
import {
  THEME_FOOTER_FTL_PATH,
  THEME_TEMPLATE_FTL_PATH,
  themeLoginPath,
  themeLoginResourcePath,
} from '../keycloak-theme/paths'

/** Remove editor-only data-kc-state attributes from exported templates */
export function stripDataKcStateAttributes(markup: string): string {
  if (!markup)
    return ''
  if (!markup.includes('data-kc-state'))
    return markup

  return markup
    .replace(/\sdata-kc-state="[^"]*"/g, '')
    .replace(/\sdata-kc-state='[^']*'/g, '')
}

/** Fill in default assets for categories that have no explicit selection. */
export function getEffectiveAppliedAssets(
  appliedAssets: AppliedAssets,
  uploadedAssets: UploadedAsset[],
  options: { suppressBackground?: boolean, suppressDefaultBackground?: boolean } = {},
): AppliedAssets {
  const next: AppliedAssets = { ...appliedAssets }
  if (options.suppressBackground) {
    delete next.background
  }

  const defaultAssetsByCategory: Array<'background' | 'logo'> = ['background', 'logo']

  for (const category of defaultAssetsByCategory) {
    if (category === 'background' && (options.suppressBackground || options.suppressDefaultBackground)) {
      continue
    }
    if (!next[category]) {
      const defaultAsset = uploadedAssets.find(
        asset => asset.category === category && asset.isDefault,
      )
      if (defaultAsset) {
        next[category] = defaultAsset.id
      }
    }
  }
  return next
}

function isConcreteQuickStartBackgroundColor(value: string | undefined): boolean {
  const normalized = (value || '').trim().toLowerCase()
  return Boolean(normalized && !normalized.startsWith('var(') && normalized !== 'transparent')
}

export function hasExplicitQuickStartBackgroundColor(cssText: string): boolean {
  for (const [, declarations] of collectDeclarationsBySelector(cssText)) {
    for (const [property, value] of Object.entries(declarations)) {
      if (property.startsWith('--quickstart-bg-color') && isConcreteQuickStartBackgroundColor(value)) {
        return true
      }
    }
  }
  return false
}

/** Extract last path segment as filename */
export function getFilename(path: string): string {
  const parts = path.split('/')
  return parts[parts.length - 1] || ''
}

/** Build Google Fonts @import CSS from user CSS + applied assets */
function getGoogleFontsCss(cssText: string, applied: AppliedAssets): string {
  const families = new Set(extractGoogleFontsFromCss(cssText))
  const appliedGoogleFont = getGoogleFontFamilyFromId(applied.bodyFont)
  if (appliedGoogleFont) {
    families.add(appliedGoogleFont)
  }
  return buildGoogleFontsImportCSS(Array.from(families))
}

function isStaticAppShell(content: string): boolean {
  return /^\s*<!doctype html(?:\s|>)/i.test(content) && !content.includes('<#')
}

/** Fetch a local template.ftl when present; otherwise let Keycloak inherit it from the parent. */
export async function fetchTemplateFtl(themeId: string): Promise<string> {
  const response = await fetch(themeLoginPath(themeId, THEME_TEMPLATE_FTL_PATH))
  if (!response.ok) {
    return ''
  }
  const content = await response.text()
  return isStaticAppShell(content) ? '' : content
}

/** Fetch the optional footer.ftl for a theme */
export async function fetchFooterFtl(themeId: string): Promise<string | null> {
  const response = await fetch(themeLoginPath(themeId, THEME_FOOTER_FTL_PATH))
  if (!response.ok) {
    return null
  }
  const content = await response.text()
  return isStaticAppShell(content) ? null : content
}

/** Fetch custom FTL files (excluding template.ftl and footer.ftl) from a theme's login folder. */
export async function fetchCustomFtlFiles(themeId: string): Promise<Record<string, string>> {
  try {
    const response = await fetch(`/api/ftl-files?variantId=${encodeURIComponent(themeId)}`)
    if (!response.ok) {
      return {}
    }
    const data = await response.json()
    const filenames: string[] = data.files ?? []
    if (filenames.length === 0) {
      return {}
    }

    const entries = await Promise.all(
      filenames.map(async (filename) => {
        const ftlResponse = await fetch(themeLoginPath(themeId, filename))
        if (!ftlResponse.ok) {
          return null
        }
        return [filename, await ftlResponse.text()] as const
      }),
    )
    return Object.fromEntries(entries.filter((e): e is NonNullable<typeof e> => e !== null))
  }
  catch {
    return {}
  }
}

/** Filter CSS files to only those that exist locally (not inherited from parent theme). */
export async function filterLocalCssFiles(
  themeId: string,
  files: Record<string, string>,
): Promise<Record<string, string>> {
  const result: Record<string, string> = {}
  await Promise.all(
    Object.entries(files).map(async ([cssPath, css]) => {
      const response = await fetch(themeLoginResourcePath(themeId, cssPath))
      if (response.ok && response.headers.get('X-Theme-Source') !== 'parent') {
        result[cssPath] = css
      }
    }),
  )
  return result
}

/** Reverse-engineer applied asset references from CSS text */
export function parseAppliedAssetsFromCss(
  cssText: string,
  assets: UploadedAsset[],
): { applied: AppliedAssets, cleanedCss: string } {
  const applied: AppliedAssets = {}
  let cleanedCss = cssText || ''

  const normalizeAssetName = (value: string): string => {
    return decodeURIComponent(value).split('?')[0].split('#')[0]
  }

  const findAssetByCssReference = (category: UploadedAsset['category'], name: string) => {
    return assets.find(a => a.category === category && a.name.toLowerCase() === name.toLowerCase())
  }

  // Parse background
  if (cssText.includes('/* @kte:background=none */'))
    applied.background = NONE_ASSET_ID
  const bgVarMatch = cssText.match(/--(?:keycloak|quickstart)-bg-logo-url\s*:\s*url\(["']?\.\.\/img\/backgrounds\/([^"']+)["']?\)/i)
  const bgNameRaw = bgVarMatch?.[1]
  if (!applied.background && bgNameRaw) {
    const bgAsset = findAssetByCssReference('background', normalizeAssetName(bgNameRaw))
    if (bgAsset) {
      applied.background = bgAsset.id
    }
  }
  if (!applied.background) {
    const bgRuleMatch = cssText.match(/background(?:-image)?\s*:\s*url\(["']?(?:\.\.\/img\/backgrounds\/)?([^"')]+)["']?\)/i)
    const bgNameRaw2 = bgRuleMatch?.[1]
    if (bgNameRaw2) {
      const bgAsset = findAssetByCssReference('background', normalizeAssetName(bgNameRaw2))
      if (bgAsset) {
        applied.background = bgAsset.id
      }
    }
  }

  // Parse logo
  const logoVarMatch = cssText.match(/--(?:keycloak|quickstart)-logo-url\s*:\s*url\(["']?\.\.\/img\/logos\/([^"']+)["']?\)/i)
  const logoNameRaw = logoVarMatch?.[1]
  if (logoNameRaw) {
    const logoAsset = findAssetByCssReference('logo', normalizeAssetName(logoNameRaw))
    if (logoAsset) {
      applied.logo = logoAsset.id
    }
  }

  // Parse body font
  const quickStartFontVarMatch = cssText.match(/--quickstart-font-family\s*:\s*['"]?([^"',;]+)['"]?/i)
  const fontVarMatch = cssText.match(/--pf-v5-global--FontFamily--(?:text|sans-serif)\s*:\s*['"]?([^"',;]+)['"]?/i)
  const bodyMatch = cssText.match(/body\s*\{[^}]*font-family\s*:\s*['"]?([^"',;]+)['"]?/i)
  const fontFamily = (quickStartFontVarMatch?.[1] || fontVarMatch?.[1] || bodyMatch?.[1])?.trim()
  if (fontFamily) {
    const fontAsset = assets.find(a => a.category === 'font' && a.fontFamily === fontFamily)
    if (fontAsset) {
      applied.bodyFont = fontAsset.id
    }
    else {
      const googleFamily = normalizeGoogleFontFamily(fontFamily)
      if (googleFamily) {
        applied.bodyFont = toGoogleFontId(googleFamily)
      }
    }
  }

  cleanedCss = cleanedCss
    .replace(/(?:body:not\(#\\9\)\s*,\s*html:not\(#\\9\)|html:not\(#\\9\)\s*,\s*body:not\(#\\9\))\s*\{[^{}]*background\s*:\s*url\([^)]*\)[^{}]*\}\s*/gi, '')
    .replace(/(?:body\s*,\s*html|html\s*,\s*body)\s*\{[^{}]*background\s*:\s*url\([^)]*\.\.\/img\/backgrounds\/[^)]*\)[^{}]*\}\s*/gi, '')
    .replace(/(?:body\s*,\s*html|html\s*,\s*body|body|html)\s*\{[^{}]*background(?:-image)?\s*:\s*url\([^)]*\)[^{}]*\}\s*/gi, '')
    .replace(/body[^{}]*\.kcLogin\s*\{[^{}]*background(?:-image)?\s*:[^{}]*\}\s*/gi, '')
    .replace(/html\s+body\s+\.pf-v5-c-login\s*\{[^{}]*background-image\s*:\s*none[^{}]*\}\s*/gi, '')
    .replace(/--(?:keycloak|quickstart)-bg-logo-url\s*:\s*none\s*;?/gi, '')
    .replace(/--(?:keycloak|quickstart)-bg-logo-url\s*:\s*url\([^)]*\)\s*;?/gi, '')
    .replace(/--(?:keycloak|quickstart)-logo-url\s*:\s*none\s*;?/gi, '')
    .replace(/--(?:keycloak|quickstart)-logo-url\s*:\s*url\([^)]*\)\s*;?/gi, '')

  return { applied, cleanedCss }
}

/** Assemble the full export payload from all CSS sources */
export function assembleExportPayload(params: {
  sourceCss: string
  uploadedAssets: UploadedAsset[]
  appliedAssets: AppliedAssets
  editorCssContext: EditorCssContext
  assetResolutionCss?: string
  independentBackground?: boolean
}): ThemeExportPayload {
  const { sourceCss, uploadedAssets, appliedAssets, editorCssContext, assetResolutionCss = '', independentBackground = false } = params

  const uploadedFonts = uploadedAssets.filter(a => a.category === 'font')
  const uploadedBackgrounds = uploadedAssets.filter(a => a.category === 'background')
  const uploadedLogos = uploadedAssets.filter(a => a.category === 'logo')
  const uploadedFavicons = uploadedAssets.filter(a => a.category === 'favicon')
  const uploadedImages = uploadedAssets.filter(a => a.category === 'image')
  const uploadedVarImages = [...uploadedBackgrounds, ...uploadedLogos, ...uploadedImages]

  const uploadedFontsCss = generateExportFontCSS(uploadedFonts)
  const uploadedImagesCss = generateExportImageCSS(uploadedVarImages)
  const cssForAssetResolution = [editorCssContext.colorPresetCss, assetResolutionCss].filter(Boolean).join('\n\n')
  const hasExplicitBackgroundColor = !independentBackground && hasExplicitQuickStartBackgroundColor(cssForAssetResolution)
  const effectiveAppliedAssets = getEffectiveAppliedAssets(appliedAssets, uploadedAssets, {
    suppressBackground: hasExplicitBackgroundColor,
    suppressDefaultBackground: independentBackground || hasExplicitBackgroundColor,
  })
  const appliedAssetsCss = generateExportAppliedCSS(effectiveAppliedAssets, uploadedAssets, independentBackground)
  const googleFontsCss = getGoogleFontsCss(sourceCss, appliedAssets)

  const generatedCss = [
    editorCssContext.presetCss,
    editorCssContext.colorPresetCss,
    googleFontsCss,
    uploadedFontsCss,
    uploadedImagesCss,
    appliedAssetsCss,
  ].filter(Boolean).join('\n\n')

  const appliedFavicon = appliedAssets.favicon
    ? uploadedAssets.find(a => a.id === appliedAssets.favicon)
    : uploadedFavicons[0]

  return {
    // Keep generated CSS as-is for export stability.
    // Stripping selectors at this stage can unintentionally rewrite valid
    // theme rules after editor modifications.
    generatedCss,
    uploadedFonts,
    uploadedBackgrounds,
    uploadedLogos,
    uploadedImages,
    appliedFavicon,
  }
}

// --- Quick-start CSS export utilities ---

const NATIVE_LIGHT_SCOPE = ':root'
const NATIVE_DARK_SCOPE = ':root.pf-v6-theme-dark'

const QUICK_START_LIGHT_VARIABLE_SCOPE = `:root,
html:not(.kcDarkModeClass) body:not(.kcDarkModeClass),
html:not(.kcDarkModeClass) body#keycloak-bg:not(.kcDarkModeClass)`
const QUICK_START_DARK_VARIABLE_SCOPE = `html.kcDarkModeClass,
html.kcDarkModeClass body,
html.kcDarkModeClass body#keycloak-bg,
body.kcDarkModeClass,
body#keycloak-bg.kcDarkModeClass`

export function extractCssImports(cssText: string): { imports: string[], cssWithoutImports: string } {
  if (!cssText.trim()) {
    return { imports: [], cssWithoutImports: '' }
  }

  const imports: string[] = []
  const remaining: string[] = []
  let offset = 0
  const ast = parse(cssText, { positions: true, parseValue: false })
  if (ast.type === 'StyleSheet') {
    ast.children.forEach((node) => {
      if (node.type !== 'Atrule' || !node.loc || !['import', 'charset'].includes(node.name.toLowerCase()))
        return
      const { start, end } = node.loc
      if (node.name.toLowerCase() === 'import')
        imports.push(cssText.slice(start.offset, end.offset).trim())
      remaining.push(cssText.slice(offset, start.offset))
      offset = end.offset
    })
  }
  remaining.push(cssText.slice(offset))
  const cssWithoutImports = remaining.join('').trim()
  return {
    imports,
    cssWithoutImports,
  }
}

export function mergeCssImports(imports: string[]): string {
  const uniqueImports = Array.from(new Set(
    imports
      .map(entry => entry.trim())
      .filter(Boolean),
  ))
  return uniqueImports.join('\n')
}

function toQuickStartCssOptions(settings: QuickSettings, hasLogo: boolean): QuickStartCssOptions {
  return {
    primaryColor: settings.colorPresetPrimaryColor,
    secondaryColor: settings.colorPresetSecondaryColor,
    fontFamily: settings.colorPresetFontFamily,
    bgColor: settings.colorPresetBgColor,
    borderRadius: settings.colorPresetBorderRadius,
    cardShadow: settings.colorPresetCardShadow,
    headingFontFamily: settings.colorPresetHeadingFontFamily,
    showClientName: settings.showClientName,
    showRealmName: settings.showRealmName,
    infoMessage: settings.infoMessage,
    imprintUrl: settings.imprintUrl,
    dataProtectionUrl: settings.dataProtectionUrl,
    hasLogo,
  }
}

function buildQuickStartNonVariableCssForSettings(settings: QuickSettings, hasLogo: boolean): string {
  return buildQuickStartNonVariableCss(toQuickStartCssOptions(settings, hasLogo))
}

export function buildModeAwareQuickStartCssParts(
  settingsByMode: ImportedQuickSettingsByMode | undefined,
  hasLogo = false,
  options: Pick<QuickStartCssOptions, 'independentBackground' | 'preserveNativeShapeDefaults'> = {},
): {
  sharedCss: string
  variablesCss: string
} {
  const light = settingsByMode?.light as QuickSettings | undefined
  if (!light) {
    return { sharedCss: '', variablesCss: '' }
  }

  const lightCss = buildQuickStartNonVariableCssForSettings(light, hasLogo)
  const lightCssParts = extractCssImports(lightCss)
  const sharedQuickStartCss = lightCssParts.cssWithoutImports.trim()
  const lightScope = options.preserveNativeShapeDefaults ? NATIVE_LIGHT_SCOPE : QUICK_START_LIGHT_VARIABLE_SCOPE
  const darkScope = options.preserveNativeShapeDefaults ? NATIVE_DARK_SCOPE : QUICK_START_DARK_VARIABLE_SCOPE
  const lightVariablesCss = buildScopedQuickStartVariablesCss(lightScope, buildQuickStartVariableMap({ ...toQuickStartCssOptions(light, hasLogo), ...options }))

  const dark = settingsByMode?.dark as QuickSettings | undefined
  const darkImports = dark
    ? extractCssImports(buildQuickStartNonVariableCssForSettings(dark, hasLogo)).imports
    : []
  const quickStartImportsCss = mergeCssImports([
    ...lightCssParts.imports,
    ...darkImports,
  ])
  const darkVariablesCss = dark
    ? buildScopedQuickStartVariablesCss(darkScope, buildQuickStartVariableMap({ ...toQuickStartCssOptions(dark, hasLogo), ...options }))
    : ''

  return {
    sharedCss: [quickStartImportsCss, sharedQuickStartCss].filter(Boolean).join('\n\n'),
    variablesCss: [lightVariablesCss, darkVariablesCss].filter(Boolean).join('\n\n'),
  }
}
