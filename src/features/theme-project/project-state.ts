import type { ProjectArchiveFiles, ThemeProject } from './project'
import { create } from 'zustand'

interface ThemeProjectState {
  project?: ThemeProject
  sourceArchiveName?: string
  archiveFiles: ProjectArchiveFiles
}

// Like uploaded assets, imported binary archive resources are scoped to this editor session.
export const THEME_PROJECT_IMPORTED_EVENT = 'themeProjectImported'

export const useThemeProjectStore = create<ThemeProjectState>(() => ({ archiveFiles: {} }))
