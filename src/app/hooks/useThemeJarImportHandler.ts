import type { ThemeConfig } from '../../features/presets/types'
import type { JarImportResult as ThemeImportData } from '../../features/theme-export/types'
import type { ThemeProject } from '../../features/theme-project/project'
import { useEffect } from 'react'
import { editorActions } from '../../features/editor/actions'
import { QUICK_START_CSS_PATH, singleFileMap } from '../../features/editor/lib/css-files'
import { sanitizeThemeCssSourceForEditor } from '../../features/editor/lib/css-source-sanitizer'
import { DEFAULT_BOOTSTRAP_VARIANT_ID, DEFAULT_FRAMEWORK_ID } from '../../features/editor/lib/framework-bindings/types'
import { DEFAULT_LAYOUT_ID } from '../../features/editor/lib/layouts/types'
import { assetStore } from '../../features/editor/stores/asset-store'
import { getThemeCssStructuredCached, resolveThemeIdFromConfig } from '../../features/presets/queries'
import { THEME_JAR_IMPORTED_EVENT } from '../../features/theme-export/jar-import-service'
import { THEME_PROJECT_IMPORTED_EVENT, useThemeProjectStore } from '../../features/theme-project/project-state'

export function useThemeJarImportHandler(params: {
  isDarkMode: boolean
  selectedThemeId: string
  themeConfig: ThemeConfig
}): void {
  const { isDarkMode, selectedThemeId, themeConfig } = params

  useEffect(() => {
    const handleThemeJarImported = (event: Event) => {
      void (async () => {
        const detail = (event as CustomEvent<ThemeImportData | undefined>).detail
        if (!detail) {
          return
        }

        useThemeProjectStore.setState({
          project: detail.project,
          archiveFiles: detail.projectArchiveFiles ?? {},
          sourceArchiveName: detail.sourceArchiveName,
        })
        const targetThemeId = resolveThemeIdFromConfig(themeConfig, detail.sourceThemeId || detail.themeName || selectedThemeId)
        editorActions.setFrameworkIdForTheme(detail.frameworkId ?? DEFAULT_FRAMEWORK_ID, targetThemeId)
        editorActions.setBootstrapVariantIdForTheme(detail.bootstrapVariantId ?? DEFAULT_BOOTSTRAP_VARIANT_ID, targetThemeId)
        editorActions.setLayoutIdForTheme(detail.layoutId ?? DEFAULT_LAYOUT_ID, targetThemeId)
        const themeCssStructured = await getThemeCssStructuredCached(targetThemeId).catch(() => ({ quickStartDefaults: '', stylesCss: '' }))
        const importedCss = sanitizeThemeCssSourceForEditor((detail.css || '').trim())
        const importedQuickStartCss = (detail.quickStartCss || '').trim() || themeCssStructured.quickStartDefaults
        const importedCssFiles = detail.stylesCssFiles && Object.keys(detail.stylesCssFiles).length > 0
          ? { [QUICK_START_CSS_PATH]: importedQuickStartCss, ...detail.stylesCssFiles }
          : { [QUICK_START_CSS_PATH]: importedQuickStartCss, ...singleFileMap(importedCss) }
        editorActions.applyThemeCssData({
          themeId: targetThemeId,
          stylesCss: importedCss,
          stylesCssFiles: importedCssFiles,
          quickStartDefaults: importedQuickStartCss,
          quickSettingsMode: isDarkMode ? 'dark' : 'light',
          replaceQuickSettingsStyles: true,
        })
        editorActions.applyThemeContentDefaults(themeConfig, targetThemeId)
        editorActions.applyImportedQuickSettingsForPreset(detail.quickSettingsByMode)
        editorActions.applyImportedLocalization(detail.enabledLocales, detail.quickStartContentByLocale)
        const importedAssets = detail.uploadedAssets || []
        const importedCategories = new Set(importedAssets.map(a => `${a.category}:${a.name}`))
        const preservedDefaults = assetStore.getState().uploadedAssets.filter(
          a => a.isDefault && !importedCategories.has(`${a.category}:${a.name}`),
        )
        editorActions.setUploadedAssets([...preservedDefaults, ...importedAssets])
        editorActions.setAppliedAssets(detail.appliedAssets || {})
      })()
    }

    const handleProjectImported = (event: Event) => {
      const project = (event as CustomEvent<ThemeProject>).detail
      useThemeProjectStore.setState({ project })
      const login = project.overrides.login
      if (!login)
        return
      const themeId = resolveThemeIdFromConfig(themeConfig, login.sourceThemeId ?? selectedThemeId)
      editorActions.setFrameworkIdForTheme(login.frameworkId ?? DEFAULT_FRAMEWORK_ID, themeId)
      editorActions.setBootstrapVariantIdForTheme(login.bootstrapVariantId ?? DEFAULT_BOOTSTRAP_VARIANT_ID, themeId)
      editorActions.setLayoutIdForTheme(login.layout ?? DEFAULT_LAYOUT_ID, themeId)
      if (themeId !== selectedThemeId)
        void editorActions.applyThemeSelection(themeId)
    }

    window.addEventListener(THEME_JAR_IMPORTED_EVENT, handleThemeJarImported as EventListener)
    window.addEventListener(THEME_PROJECT_IMPORTED_EVENT, handleProjectImported)
    return () => {
      window.removeEventListener(THEME_PROJECT_IMPORTED_EVENT, handleProjectImported)
      window.removeEventListener(THEME_JAR_IMPORTED_EVENT, handleThemeJarImported as EventListener)
    }
  }, [isDarkMode, selectedThemeId, themeConfig])
}
