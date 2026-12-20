import type { BootstrapVariantId, FrameworkId } from '../editor/lib/framework-bindings/types'
import type { LayoutId } from '../editor/lib/layouts/types'
import { FRAMEWORK_BINDINGS } from '../editor/lib/framework-bindings/metadata'
import { readMessageProperty } from '../preview/lib/message-properties'

export const LEGACY_EDITOR_METADATA_FILENAME = 'keycloak-theme-editor.json'

interface ReimportHints {
  sourceThemeId?: string
  frameworkId?: FrameworkId
  bootstrapVariantId?: BootstrapVariantId
  layoutId?: LayoutId
}

const HINT_LINE = /^#[ \t]+@kte:(source-theme|bootstrap-variant)=([\w/-]+)[ \t]*$/gm
const THEME_ID = /^[\w-]+(?:\/[\w-]+)*$/
const LAYOUT_BLOCK = /\/\* @kte:layout-start:(card|horizontal|split) \*\/[\s\S]*?\/\* @kte:layout-end \*\//g

function isBootstrapVariant(value: unknown): value is BootstrapVariantId {
  return typeof value === 'string' && /^[a-z]+$/.test(value)
}

function isLayout(value: unknown): value is LayoutId {
  return value === 'card' || value === 'horizontal' || value === 'split'
}

/** Provenance not otherwise recoverable from runtime files. Java properties ignores comments. */
export function addReimportHints(properties: string, hints: {
  sourceThemeId: string
  bootstrapVariantId?: BootstrapVariantId
}): string {
  const clean = properties.replace(HINT_LINE, '').trimEnd()
  const provenance = THEME_ID.test(hints.sourceThemeId) ? `# @kte:source-theme=${hints.sourceThemeId}` : ''
  const bootstrap = isBootstrapVariant(hints.bootstrapVariantId) && hints.bootstrapVariantId !== 'default'
    ? `# @kte:bootstrap-variant=${hints.bootstrapVariantId}`
    : ''
  return `${[clean, provenance, bootstrap].filter(Boolean).join('\n')}\n`
}

export function markExportedLayout(id: LayoutId, css: string): string {
  if (!css.trim())
    return css
  return `/* @kte:layout-start:${id} */\n${css.trim()}\n/* @kte:layout-end */`
}

/** Reapply the current layout from its library instead of accumulating its generated CSS. */
export function removeGeneratedLayout(css: string): string {
  return css.replace(LAYOUT_BLOCK, '').trim()
}

function readLegacyMetadata(json: string): ReimportHints {
  try {
    const parsed: unknown = JSON.parse(json)
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed))
      return parsed as ReimportHints
  }
  catch {}
  return {}
}

export function readReimportHints(properties: string, cssFiles: Record<string, string>, legacyJson: string): ReimportHints {
  const hints = Object.fromEntries([...properties.matchAll(HINT_LINE)].map(([, key, value]) => [key, value]))
  const legacy = hints['source-theme'] ? {} : readLegacyMetadata(legacyJson)
  const source = hints['source-theme'] || legacy.sourceThemeId
  const sourceThemeId = typeof source === 'string' && THEME_ID.test(source) ? source : undefined
  const declaredStyles = (readMessageProperty(properties, 'styles') || '').split(/\s+/).filter(Boolean)
  const framework = FRAMEWORK_BINDINGS.find(binding => binding.customCssPath && declaredStyles.includes(binding.customCssPath))
  const frameworkId = framework?.id ?? FRAMEWORK_BINDINGS.find(binding => binding.id === legacy.frameworkId)?.id
  const variant = hints['bootstrap-variant'] ?? legacy.bootstrapVariantId
  const bootstrapVariantId = frameworkId === 'bootstrap' && isBootstrapVariant(variant) ? variant : undefined
  const layout = Object.values(cssFiles).flatMap(css => [...css.matchAll(LAYOUT_BLOCK)]).at(-1)?.[1] ?? legacy.layoutId
  const layoutId = isLayout(layout) ? layout : undefined
  return { sourceThemeId, frameworkId, bootstrapVariantId, layoutId }
}
