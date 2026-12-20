import type { BootstrapVariantId, FrameworkId } from '../editor/lib/framework-bindings/types'
import type { LayoutId } from '../editor/lib/layouts/types'

export const THEME_PROJECT_PATH = 'META-INF/keycloak-theme-project.json'
export const THEME_PROJECT_STYLES = 'css/keycloak-project.css'
export const PROJECT_THEME_TYPES = ['login', 'account', 'admin', 'email', 'welcome'] as const
export type ProjectThemeType = typeof PROJECT_THEME_TYPES[number]
export type ArchiveThemeType = ProjectThemeType | 'common'

export interface ThemeAppearance {
  primaryColor?: string
  secondaryColor?: string
  backgroundColor?: string
  /** Shared asset path under common/resources, or null to suppress the image. */
  backgroundImage?: string | null
  logo?: string | null
}

type ThemeOverride<T extends ProjectThemeType> = ThemeAppearance & {
  parent?: string
} & (T extends 'login' ? {
  sourceThemeId?: string
  frameworkId?: FrameworkId
  bootstrapVariantId?: BootstrapVariantId
  layout?: LayoutId
  cardRadius?: number
} : Record<never, never>)

export interface ThemeProject {
  version: 1
  defaults: ThemeAppearance
  overrides: { [T in ProjectThemeType]?: ThemeOverride<T> }
}

/** Non-login files from the same registered theme, relative to its theme root. */
export type ProjectArchiveFiles = Record<string, Uint8Array>

const COLORS = ['primaryColor', 'secondaryColor', 'backgroundColor'] as const
const IMAGES = ['backgroundImage', 'logo'] as const
const COLOR = /^#(?:[\da-f]{3}|[\da-f]{6})$/i
const ID = /^[\w.-]+(?:\/[\w.-]+)*$/
const ASSET = /^img\/(?:[\w-]+\/)*[\w.-]+\.(?:png|jpe?g|svg|webp|gif|ico)$/i

export function isProjectThemeType(value: string): value is ProjectThemeType {
  return (PROJECT_THEME_TYPES as readonly string[]).includes(value)
}

export function isArchiveThemeType(value: string): value is ArchiveThemeType {
  return value === 'common' || isProjectThemeType(value)
}

export function isSafeArchivePath(path: string): boolean {
  return path.length > 0 && !/[<>:"|?*\\]/.test(path) && ![...path].some(char => char < ' ')
    && path.split('/').every(part => part && part !== '.' && part !== '..' && !['__proto__', 'prototype', 'constructor'].includes(part))
}

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('Expected a theme project object')
  return value as Record<string, unknown>
}

function readAppearance(input: Record<string, unknown>): ThemeAppearance {
  const appearance: ThemeAppearance = {}
  for (const key of COLORS) {
    const value = input[key]
    if (value === undefined)
      continue
    if (typeof value !== 'string' || !COLOR.test(value))
      throw new Error(`${key} must be a hex color`)
    appearance[key] = value
  }
  for (const key of IMAGES) {
    const value = input[key]
    if (value === undefined)
      continue
    if (value !== null && (typeof value !== 'string' || !ASSET.test(value) || !isSafeArchivePath(value)))
      throw new Error(`${key} must be an image path under img/ or null`)
    appearance[key] = value
  }
  return appearance
}

function readId(value: unknown, key: string, rootOnly = false): string | undefined {
  if (value === undefined)
    return undefined
  if (typeof value !== 'string' || !ID.test(value) || !isSafeArchivePath(value) || (rootOnly && value.includes('/')))
    throw new Error(`Invalid ${key}`)
  return value
}

export function parseThemeProject(text: string): ThemeProject {
  const raw = object(JSON.parse(text))
  if (raw.version !== 1)
    throw new Error('Unsupported theme project version')
  const defaults = readAppearance(object(raw.defaults ?? {}))
  const overrides: ThemeProject['overrides'] = {}
  for (const [type, value] of Object.entries(object(raw.overrides ?? {}))) {
    if (!isProjectThemeType(type))
      throw new Error(`Unknown theme type: ${type}`)
    const input = object(value)
    const appearance = readAppearance(input)
    const parent = readId(input.parent, 'parent', true)
    const settings = { ...appearance, ...(parent ? { parent } : {}) }
    if (type !== 'login') {
      if (input.cardRadius !== undefined || input.layout !== undefined)
        throw new Error('cardRadius and layout are login-only settings')
      overrides[type] = settings
      continue
    }
    const sourceThemeId = readId(input.sourceThemeId, 'source theme')
    const variant = readId(input.bootstrapVariantId, 'Bootstrap variant', true)
    const frameworkId = input.frameworkId
    const layout = input.layout
    const cardRadius = input.cardRadius
    if (cardRadius !== undefined && (typeof cardRadius !== 'number' || !Number.isFinite(cardRadius) || cardRadius < 0 || cardRadius > 128))
      throw new Error('Login cardRadius must be a number from 0 to 128 pixels')
    overrides.login = {
      ...settings,
      ...(sourceThemeId ? { sourceThemeId } : {}),
      ...(frameworkId === 'native' || frameworkId === 'bootstrap' || frameworkId === 'bulma' || frameworkId === 'carbon' ? { frameworkId } : {}),
      ...(variant && /^[a-z]+$/.test(variant) ? { bootstrapVariantId: variant as BootstrapVariantId } : {}),
      ...(layout === 'card' || layout === 'horizontal' || layout === 'split' ? { layout } : {}),
      ...(typeof cardRadius === 'number' ? { cardRadius } : {}),
    }
  }
  return { version: 1, defaults, overrides }
}

export function resolveThemeAppearance(project: ThemeProject, type: ProjectThemeType): ThemeAppearance {
  const override = project.overrides[type]
  const resolved: ThemeAppearance = {}
  for (const key of COLORS) {
    const value = override?.[key] ?? project.defaults[key]
    if (value !== undefined)
      resolved[key] = value
  }
  for (const key of IMAGES) {
    // null is an explicit removal, not a request to inherit.
    const value = override?.[key] === undefined ? project.defaults[key] : override[key]
    if (value !== undefined)
      resolved[key] = value
  }
  return resolved
}
