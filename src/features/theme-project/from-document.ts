import type { ThemeDocument } from '../theme-document/types'
import type { ThemeProject } from './project'

export function projectFromThemeDocument(document: ThemeDocument): ThemeProject {
  return {
    version: 1,
    defaults: document.project?.defaults ?? {},
    overrides: {
      ...document.project?.overrides,
      login: {
        ...document.project?.overrides.login,
        sourceThemeId: document.sourceThemeId,
        frameworkId: document.frameworkId,
        bootstrapVariantId: document.frameworkId === 'bootstrap' ? document.bootstrapVariantId : undefined,
        layout: document.layoutId,
      },
    },
  }
}
