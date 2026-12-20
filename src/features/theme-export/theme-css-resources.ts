import { parse, walk } from 'css-tree'
import { themeLoginResourcePath } from '../keycloak-theme/paths'

/** Find local image files referenced by theme CSS, including var() fallbacks. */
export function collectThemeCssImages(files: Record<string, string>): string[] {
  const images = new Set<string>()
  const base = new URL('https://theme.invalid/resources/')
  for (const [cssPath, css] of Object.entries(files)) {
    const stylesheet = new URL(cssPath, base)
    walk(parse(css, { parseCustomProperty: true }), {
      visit: 'Url',
      enter({ value }) {
        if (!/^(?:\.\.?\/)?\w[\w./-]*(?:[?#].*)?$/.test(value))
          return
        const resource = new URL(value, stylesheet)
        if (resource.origin !== base.origin || !resource.pathname.startsWith('/resources/img/'))
          return
        images.add(resource.pathname.slice(base.pathname.length))
      },
    })
  }
  return [...images]
}

export async function fetchThemeCssImages(themeId: string, files: Record<string, string>): Promise<Record<string, Blob>> {
  const entries = await Promise.all(collectThemeCssImages(files).map(async (path) => {
    try {
      const response = await fetch(themeLoginResourcePath(themeId, path))
      // Vite responds with the application shell for missing static files.
      if (response.ok && response.headers.get('Content-Type')?.startsWith('image/'))
        return [path, await response.blob()] as const
    }
    catch {
      // Uploaded or user-managed resources may not be present in the preset.
    }
    return undefined
  }))
  return Object.fromEntries(entries.filter(entry => entry !== undefined))
}
