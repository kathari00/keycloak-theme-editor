import { DEFAULT_LOCALE_TAG } from '../../i18n/locale-catalog'
import { getThemeCssStructuredCached } from '../../presets/queries'
import { useThemeProjectStore } from '../../theme-project/project-state'
import { buildQuickSettingsStorageKey, DEFAULT_THEME_ID } from '../lib/quick-settings'
import {
  ASSET_STORE_STORAGE_KEY,
  CORE_STORE_STORAGE_KEY,
  DARK_MODE_STORAGE_KEY,
  HISTORY_STORE_STORAGE_KEY,
  PRESET_STORE_STORAGE_KEY,
  THEME_STORE_STORAGE_KEY,
  USER_CSS_STORAGE_KEY,
} from '../lib/storage-keys'
import { assetStore } from '../stores/asset-store'
import { coreStore } from '../stores/core-store'
import { historyStore } from '../stores/history-store'
import { createDefaultPresetState, presetStore } from '../stores/preset-store'
import { themeStore } from '../stores/theme-store'
import { themeSelectionActions } from './theme-selection-actions'

function clearPersistedEditorState() {
  if (typeof window === 'undefined') {
    return
  }

  const storage = window.localStorage
  storage.removeItem(THEME_STORE_STORAGE_KEY)
  storage.removeItem(PRESET_STORE_STORAGE_KEY)
  storage.removeItem(CORE_STORE_STORAGE_KEY)
  storage.removeItem(ASSET_STORE_STORAGE_KEY)
  storage.removeItem(HISTORY_STORE_STORAGE_KEY)
  storage.removeItem(USER_CSS_STORAGE_KEY)
  storage.removeItem(DARK_MODE_STORAGE_KEY)
}

export const resetActions = {
  resetAll: async () => {
    clearPersistedEditorState()
    useThemeProjectStore.setState({ project: undefined, archiveFiles: {}, sourceArchiveName: undefined })

    const defaultAssets = assetStore.getState().uploadedAssets.filter(asset => asset.isDefault)
    const defaultBackground = defaultAssets.find(asset => asset.category === 'background')
    const defaultLogo = defaultAssets.find(asset => asset.category === 'logo')
    const nextAppliedAssets = {
      ...(defaultBackground ? { background: defaultBackground.id } : {}),
      ...(defaultLogo ? { logo: defaultLogo.id } : {}),
    }
    assetStore.setState(() => ({
      uploadedAssets: defaultAssets,
      appliedAssets: nextAppliedAssets,
      appliedAssetsByTheme: {
        [DEFAULT_THEME_ID]: nextAppliedAssets,
      },
    }))

    presetStore.setState(() => createDefaultPresetState())

    themeStore.setState(state => ({
      ...state,
      stylesCss: '',
      stylesCssByTheme: {},
      stylesCssFiles: {},
      stylesCssFilesByTheme: {},
      activeCssFilePath: '',
      themeQuickStartDefaults: '',
    }))

    const currentCoreState = coreStore.getState()
    const nextActivePageId = 'login.html'
    const nextActiveStateId = 'default'
    const previewDocumentWillReload
      = currentCoreState.activePageId !== nextActivePageId
        || currentCoreState.activeStateId !== nextActiveStateId

    coreStore.setState(state => ({
      ...state,
      isDarkMode: false,
      activePageId: nextActivePageId,
      activeStateId: nextActiveStateId,
      selectedNodeId: null,
      previewReady: previewDocumentWillReload ? false : state.previewReady,
      deviceId: 'desktop',
      previewLocaleTag: DEFAULT_LOCALE_TAG,
    }))

    historyStore.setState(() => ({
      activeScopeKey: buildQuickSettingsStorageKey(DEFAULT_THEME_ID, 'light'),
      stacksByScope: {},
      undoStack: [],
      redoStack: [],
      canUndo: false,
      canRedo: false,
    }))

    const { quickStartDefaults, stylesCss, stylesCssFiles } = await getThemeCssStructuredCached(DEFAULT_THEME_ID)
    themeSelectionActions.applyThemeCssData({
      themeId: DEFAULT_THEME_ID,
      stylesCss,
      stylesCssFiles,
      quickStartDefaults,
    })
  },
}
