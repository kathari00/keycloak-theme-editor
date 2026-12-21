import type { GalleryDownload, GalleryTheme } from './catalog'
import { strToU8, zipSync } from 'fflate'
import { frameworkColorSchemeScriptLine } from '../editor/lib/framework-bindings/color-scheme'
import { loadFrameworkBinding } from '../editor/lib/framework-bindings/registry'
import { buildFrameworkThemeProperties } from '../editor/lib/framework-bindings/types'
import { extractCssImports } from '../theme-export/css-export-utils'
import { addReimportHints } from '../theme-export/reimport-hints'
import { generateKeycloakThemesJson } from '../theme-export/theme-file-assembler'
import { galleryFilename } from './catalog'
import frameworkBaseProperties from './framework-base.properties?raw'
import frameworkControlsCss from './framework-controls.css?raw'
import frameworkLayoutCss from './framework-layout.css?raw'

// Inherit the installed native CSS and its defaults rather than snapshotting it.
const nativeLoginFiles = { 'login/theme.properties': 'parent=keycloak.v3\n' }

// Bootstrap's editor bridge expects a palette. Use Bootstrap's own two defaults
// at low specificity so Keycloak can override them without writing theme files.
const bootstrapDefaults = ':where(:root) { --quickstart-primary-color: #0d6efd; --quickstart-secondary-color: #6c757d; }'

async function buildFrameworkLoginFiles(framework: 'carbon' | 'bootstrap'): Promise<Record<string, string>> {
  const binding = await loadFrameworkBinding(framework)
  const customPath = binding.customCssPath
  if (!customPath || !binding.frameworkCss)
    throw new Error('Framework stylesheet is missing')

  // Current base templates use kcLoginMain*, while older templates use kcForm*.
  const properties = buildFrameworkThemeProperties(frameworkBaseProperties, {
    ...binding,
    classMap: {
      ...binding.classMap,
      kcLoginMain: ['kcFormCardClass', binding.classMap.kcFormCardClass].filter(Boolean).join(' '),
      kcLoginMainHeader: 'kcFormHeaderClass',
    },
  }).replace(/^styles=.*$/m, `styles=css/styles.css ${customPath}`)
  const colorScript = `(() => {
  const media = window.matchMedia('(prefers-color-scheme: dark)');
  const sync = () => {
    document.documentElement.classList.toggle('kcDarkModeClass', media.matches);
    ${frameworkColorSchemeScriptLine(binding)}
    document.documentElement.style.colorScheme = media.matches ? 'dark' : 'light';
  };
  sync();
  media.addEventListener('change', sync);
})();\n`
  return {
    'login/theme.properties': addReimportHints(`${properties}\nscripts=js/theme-color-mode.js\n`, { sourceThemeId: 'base' }),
    'login/resources/js/theme-color-mode.js': colorScript,
    'login/resources/css/styles.css': [
      extractCssImports(binding.frameworkCss).cssWithoutImports,
      framework === 'bootstrap' ? bootstrapDefaults : '',
      binding.bindingCss,
      frameworkControlsCss,
      frameworkLayoutCss,
    ].filter(Boolean).join('\n\n'),
    [`login/resources/${customPath}`]: '',
  }
}

export async function buildGalleryDownload(theme: GalleryTheme, format: GalleryDownload): Promise<Blob> {
  const themeRoot = `${format === 'jar' ? 'theme/' : ''}${theme.id}`
  const loginFiles = theme.framework === 'keycloak' ? nativeLoginFiles : await buildFrameworkLoginFiles(theme.framework)
  const files = Object.fromEntries(Object.entries(loginFiles).map(([name, text]) => [`${themeRoot}/${name}`, strToU8(text)]))
  if (format === 'jar')
    files['META-INF/keycloak-themes.json'] = strToU8(generateKeycloakThemesJson(theme.id))
  const bytes = new Uint8Array(zipSync(files))
  return new Blob([bytes], { type: format === 'jar' ? 'application/java-archive' : 'application/zip' })
}

export async function downloadGalleryTheme(theme: GalleryTheme, format: GalleryDownload) {
  const blob = await buildGalleryDownload(theme, format)
  const href = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = href
  link.download = galleryFilename(theme.id, format)
  link.click()
  requestAnimationFrame(() => URL.revokeObjectURL(href))
}
