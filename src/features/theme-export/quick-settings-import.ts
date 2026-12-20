import type {
  LocalizedContentOverrides,
  QuickSettings,
  QuickStartContentSettings,
} from '../editor/stores/types'
import type { ImportedQuickSettingsByMode } from './types'
import { collectDeclarationsBySelector } from '../../lib/css-ast'
import { CUSTOM_PRESET_ID } from '../editor/lib/quick-start-css'
import { classifyModeBySelector, extractQuickStartCssForMode, mapQuickStartBorderRadius, mapQuickStartCardShadow } from '../editor/lib/quick-start-css-parser'
import { DEFAULT_DATA_PROTECTION_LABEL, DEFAULT_IMPRINT_LABEL } from '../editor/stores/preset-store'
import { parseMessageProperties, readMessageProperty } from '../preview/lib/message-properties'

type QuickSettingsMode = 'light' | 'dark'
type QuickSettingsVars = Partial<Record<string, string>>

const COLOR_HEX_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i
const HIDE_REALM_RULE_PATTERN = /\/\*\s*Hide realm name\s*\*\//i
const HIDE_CLIENT_RULE_PATTERN = /\/\*\s*Hide client name\s*\*\//i

function normalizeCssValue(value: string | undefined): string {
  return (value || '').trim().replace(/\s+/g, ' ')
}

function getModeColorValue(
  vars: QuickSettingsVars,
  suffix: 'primary-color' | 'secondary-color' | 'bg-color',
  mode: QuickSettingsMode,
): string {
  const candidates = mode === 'dark'
    ? [`--quickstart-${suffix}`, `--quickstart-${suffix}-dark`, `--quickstart-${suffix}-light`]
    : [`--quickstart-${suffix}`, `--quickstart-${suffix}-light`, `--quickstart-${suffix}-dark`]

  for (const candidate of candidates) {
    const value = normalizeCssValue(vars[candidate])
    if (value && !value.startsWith('var(')) {
      return value
    }
  }

  return ''
}

function normalizeFontValue(value: string | undefined): string {
  const normalized = normalizeCssValue(value)
  if (!normalized || normalized.includes('var(')) {
    return CUSTOM_PRESET_ID
  }
  return normalized
}

function collectQuickStartVariablesByMode(cssText: string): {
  shared: QuickSettingsVars
  light: QuickSettingsVars
  dark: QuickSettingsVars
} {
  const shared: QuickSettingsVars = {}
  const light: QuickSettingsVars = {}
  const dark: QuickSettingsVars = {}

  for (const [selector, declarations] of collectDeclarationsBySelector(cssText)) {
    const mode = classifyModeBySelector(selector)
    const target = mode === 'light' ? light : mode === 'dark' ? dark : shared

    for (const [property, rawValue] of Object.entries(declarations)) {
      if (!property.startsWith('--quickstart-')) {
        continue
      }

      const value = normalizeCssValue(rawValue)
      if (!value) {
        continue
      }

      target[property] = value
    }
  }

  return { shared, light, dark }
}

function mergeVarMaps(...maps: QuickSettingsVars[]): QuickSettingsVars {
  const merged: QuickSettingsVars = {}
  for (const map of maps) {
    for (const [key, value] of Object.entries(map)) {
      if (value) {
        merged[key] = value
      }
    }
  }
  return merged
}

function buildSharedQuickStartContent(cssText: string, messagesText: string): QuickStartContentSettings {
  const infoMessage = readMessageProperty(messagesText, 'infoMessage') || ''
  const imprintUrl = readMessageProperty(messagesText, 'imprintUrl') || ''
  const dataProtectionUrl = readMessageProperty(messagesText, 'dataProtectionUrl') || ''
  const imprintLabel = readMessageProperty(messagesText, 'imprintLabel') || ''
  const dataProtectionLabel = readMessageProperty(messagesText, 'dataProtectionLabel') || ''

  return {
    showClientName: !HIDE_CLIENT_RULE_PATTERN.test(cssText),
    showRealmName: !HIDE_REALM_RULE_PATTERN.test(cssText),
    infoMessage,
    imprintUrl,
    dataProtectionUrl,
    imprintLabel: imprintLabel || DEFAULT_IMPRINT_LABEL,
    dataProtectionLabel: dataProtectionLabel || DEFAULT_DATA_PROTECTION_LABEL,
  }
}

function buildModeQuickSettings(params: {
  mode: QuickSettingsMode
  vars: QuickSettingsVars
  cssForVars: string
  sharedContent: QuickStartContentSettings
  preferThemeDefaults: boolean
}): Partial<QuickSettings> {
  const { mode, vars, cssForVars, sharedContent, preferThemeDefaults } = params
  const bgColorValue = getModeColorValue(vars, 'bg-color', mode)
  const cssForMode = extractQuickStartCssForMode(cssForVars, mode)
  const radius = vars['--quickstart-border-radius'] || vars['--quickstart-control-border-radius-default'] || ''
  const shadow = vars['--quickstart-card-shadow'] || vars['--quickstart-card-shadow-default'] || ''

  return {
    colorPresetId: CUSTOM_PRESET_ID,
    colorPresetPrimaryColor: getModeColorValue(vars, 'primary-color', mode) || (preferThemeDefaults ? '' : '#0066cc'),
    colorPresetSecondaryColor: getModeColorValue(vars, 'secondary-color', mode) || (preferThemeDefaults ? '' : '#c0c0c0'),
    colorPresetFontFamily: normalizeFontValue(vars['--quickstart-font-family']),
    colorPresetBgColor: COLOR_HEX_PATTERN.test(bgColorValue) ? bgColorValue : '',
    colorPresetBorderRadius: !radius && preferThemeDefaults ? 'theme' : mapQuickStartBorderRadius(cssForMode, radius),
    colorPresetCardShadow: !shadow && preferThemeDefaults ? 'theme' : mapQuickStartCardShadow(cssForMode, shadow),
    colorPresetHeadingFontFamily: normalizeFontValue(vars['--quickstart-heading-font-family']),
    ...sharedContent,
  }
}

export function parseLocalizedContentOverrides(messagesText: string, excludeKeys?: readonly string[]): LocalizedContentOverrides {
  const overrides: LocalizedContentOverrides = {}
  for (const [key, rawValue] of Object.entries(parseMessageProperties(messagesText))) {
    if (excludeKeys?.includes(key)) {
      continue
    }
    const value = rawValue.trim()
    if (value) {
      overrides[key] = value
    }
  }

  return overrides
}

export function parseQuickSettingsFromImportedTheme(params: {
  quickStartCss: string
  stylesCss: string
  customCss?: string
  messagesPropertiesText?: string
  preferThemeDefaults?: boolean
}): ImportedQuickSettingsByMode | undefined {
  const { quickStartCss, stylesCss, customCss = '', messagesPropertiesText = '', preferThemeDefaults = false } = params
  const cssForVars = [quickStartCss, stylesCss].filter(Boolean).join('\n\n')
  const cssForVisibility = [quickStartCss, stylesCss, customCss].filter(Boolean).join('\n\n')
  const hasQuickStartSignal = /--quickstart-(?:primary|secondary|font|heading|bg-color|border|card|gradient)|Hide client name|Hide realm name|infoMessage|imprintUrl|dataProtectionUrl/i.test(
    `${cssForVars}\n${messagesPropertiesText}`,
  )

  if (!hasQuickStartSignal) {
    return undefined
  }

  const { shared, light, dark } = collectQuickStartVariablesByMode(cssForVars)
  const sharedContent = buildSharedQuickStartContent(cssForVisibility, messagesPropertiesText)

  const lightVars = mergeVarMaps(shared, light)
  const darkVars = mergeVarMaps(shared, light, dark)

  return {
    light: buildModeQuickSettings({ mode: 'light', vars: lightVars, cssForVars, sharedContent, preferThemeDefaults }),
    dark: buildModeQuickSettings({ mode: 'dark', vars: darkVars, cssForVars, sharedContent, preferThemeDefaults }),
  }
}
