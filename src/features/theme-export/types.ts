import type { AppliedAssets, UploadedAsset } from '../assets/types'
import type { BootstrapVariantId, FrameworkId } from '../editor/lib/framework-bindings/types'
import type { LayoutId } from '../editor/lib/layouts/types'
import type { QuickSettings, QuickStartContentByLocale } from '../editor/stores/types'
import type { ProjectArchiveFiles, ThemeProject } from '../theme-project/project'

export interface ThemeExportPayload {
  generatedCss: string
  uploadedFonts: UploadedAsset[]
  uploadedBackgrounds: UploadedAsset[]
  uploadedLogos: UploadedAsset[]
  uploadedImages: UploadedAsset[]
  appliedFavicon: UploadedAsset | undefined
}

export interface AssembleThemeFilesParams {
  themeName: string
  project?: ThemeProject
  projectArchiveFiles?: ProjectArchiveFiles
  sourceArchiveName?: string
  properties: string
  templateFtl: string
  footerFtl: string | null
  /** Preset exports own these overrides; missing templates must inherit from the parent. */
  replaceTemplateOverrides?: boolean
  colorModeScript?: string
  quickStartCss: string
  stylesCss: string
  stylesCssFiles?: Record<string, string>
  messagesContent: string
  /** Extra message bundles keyed by locale tag, e.g. `de` -> file contents. */
  localeMessages?: Record<string, string>
  payload: ThemeExportPayload
  customFtlFiles?: Record<string, string>
  extraBlobs?: Record<string, Blob>
}

export type JarBuildParams = AssembleThemeFilesParams

export type DirectoryWriteParams = AssembleThemeFilesParams

export interface ImportedQuickSettingsByMode {
  light?: Partial<QuickSettings>
  dark?: Partial<QuickSettings>
}

export interface JarImportResult {
  css: string
  stylesCssFiles?: Record<string, string>
  quickStartCss?: string
  properties: string
  themeName: string
  project?: ThemeProject
  projectArchiveFiles?: ProjectArchiveFiles
  sourceArchiveName?: string
  sourceThemeId?: string
  frameworkId?: FrameworkId
  bootstrapVariantId?: BootstrapVariantId
  layoutId?: LayoutId
  quickSettingsByMode?: ImportedQuickSettingsByMode
  enabledLocales?: string[]
  quickStartContentByLocale?: QuickStartContentByLocale
  uploadedAssets: UploadedAsset[]
  appliedAssets: AppliedAssets
}

export interface EditorCssContext {
  presetCss: string
  colorPresetCss: string
}
