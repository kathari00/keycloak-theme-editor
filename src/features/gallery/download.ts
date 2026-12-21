import type { GalleryDownload, GalleryTheme } from './catalog'
import { strToU8, zipSync } from 'fflate'
import { buildBrandingTokens, serializeBrandingPreset } from '../editor/components/shared-branding/preset'
import { frameworkColorSchemeScriptLine } from '../editor/lib/framework-bindings/color-scheme'
import { loadFrameworkBinding } from '../editor/lib/framework-bindings/registry'
import { buildFrameworkThemeProperties } from '../editor/lib/framework-bindings/types'
import { getLayoutBinding } from '../editor/lib/layouts/registry'
import { buildModeAwareQuickStartCssParts, extractCssImports } from '../theme-export/css-export-utils'
import { downloadBlob } from '../theme-export/jar-export-service'
import { addReimportHints, markExportedLayout } from '../theme-export/reimport-hints'
import { generateKeycloakThemesJson } from '../theme-export/theme-file-assembler'
import { galleryFilename } from './catalog'
import frameworkBaseProperties from './framework-base.properties?raw'
import frameworkControlsCss from './framework-controls.css?raw'
import frameworkSplitCss from './framework-split.css?raw'
import nativeLoginCss from './v3-login.css?raw'

const themeProperties = 'parent=keycloak.v3\nstyles=css/styles.css\n'

// Upstream v3 exposes these PatternFly classes but not the fork's data hooks.
// Match only the native wrapper with a direct brand and main, not arbitrary FTL.
const portableLoginCss = nativeLoginCss
  .replace('[data-kc-part="container"]', ':has(> #kc-header)')
  .replaceAll('[data-kc-part="card"]', ':is([data-kc-part="card"], main.pf-v6-c-login__main)')

async function buildFrameworkLoginFiles(theme: GalleryTheme): Promise<Record<string, string>> {
  const b = theme.branding
  const framework = theme.framework
  if (!framework)
    throw new Error('Framework is missing')
  const variant = theme.bootstrapVariant ?? 'default'
  const [binding, layout] = await Promise.all([
    loadFrameworkBinding(framework, variant),
    getLayoutBinding(b.layout),
  ])
  const customPath = binding.customCssPath
  if (!customPath || !binding.frameworkCss || (b.layout !== 'card' && !layout.css))
    throw new Error('Framework or layout stylesheet is missing')

  const font = binding.id === 'carbon' ? '"IBM Plex Sans", sans-serif' : 'system-ui, sans-serif'
  const settings = {
    colorPresetId: theme.id,
    colorPresetPrimaryColor: b.primaryColor,
    colorPresetSecondaryColor: b.secondaryColor,
    colorPresetBgColor: b.backgroundColor,
    colorPresetBorderRadius: b.cardRadius,
    colorPresetCardShadow: b.cardShadow,
    colorPresetFontFamily: font,
    colorPresetHeadingFontFamily: font,
    showClientName: false,
    showRealmName: true,
    infoMessage: '',
    imprintUrl: '',
    dataProtectionUrl: '',
    imprintLabel: '',
    dataProtectionLabel: '',
  }
  const quick = buildModeAwareQuickStartCssParts({
    light: settings,
    dark: { ...settings, colorPresetBgColor: '' },
  })
  // Current base templates use kcLoginMain*, while older templates use kcForm*.
  const properties = buildFrameworkThemeProperties(frameworkBaseProperties, {
    ...binding,
    classMap: {
      ...binding.classMap,
      kcLoginMain: ['kcFormCardClass', binding.classMap.kcFormCardClass].filter(Boolean).join(' '),
      kcLoginMainHeader: 'kcFormHeaderClass',
    },
  }).replace(/^styles=.*$/m, `styles=css/quick-start.css css/styles.css ${customPath}`)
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
    'login/theme.properties': addReimportHints(`${properties}\nscripts=js/theme-color-mode.js\n`, { sourceThemeId: 'base', bootstrapVariantId: variant }),
    'login/resources/js/theme-color-mode.js': colorScript,
    'login/resources/css/quick-start.css': quick.variablesCss,
    'login/resources/css/styles.css': [
      // Strip Flatly's optional Google Fonts import. Carbon embeds IBM Plex.
      extractCssImports(binding.frameworkCss).cssWithoutImports,
      binding.bindingCss,
      extractCssImports(quick.sharedCss).cssWithoutImports,
      frameworkControlsCss,
      markExportedLayout(b.layout, layout.css.replaceAll('[data-kc-part="card-body"]', ':is([data-kc-part="card-body"], .kcLoginMainBody)')),
      b.layout === 'split' ? frameworkSplitCss : '',
    ].filter(Boolean).join('\n\n'),
    [`login/resources/${customPath}`]: '',
  }
}

export async function buildGalleryDownload(theme: GalleryTheme, format: GalleryDownload): Promise<Blob> {
  if (format === 'preset') {
    if (theme.framework)
      throw new Error('Framework themes are available as JAR or source')
    return new Blob([serializeBrandingPreset(theme.branding)], { type: 'application/json' })
  }

  // Compiled from the portable preset with the same token code as Quick Theme.
  // The reviewed v3 stylesheet is shipped so the JAR does not depend on the fork.
  const tokens = Object.entries(buildBrandingTokens(theme.branding))
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n')
  const themeRoot = `${format === 'jar' ? 'theme/' : ''}${theme.id}`
  const loginFiles = theme.framework
    ? await buildFrameworkLoginFiles(theme)
    : {
        'login/theme.properties': themeProperties,
        'login/resources/css/styles.css': `${portableLoginCss}\n:root {\n${tokens}\n}\n`,
      }
  const files = Object.fromEntries(Object.entries(loginFiles).map(([name, text]) => [`${themeRoot}/${name}`, strToU8(text)]))
  if (format === 'jar')
    files['META-INF/keycloak-themes.json'] = strToU8(generateKeycloakThemesJson(theme.id))
  const bytes = new Uint8Array(zipSync(files))
  return new Blob([bytes], { type: format === 'jar' ? 'application/java-archive' : 'application/zip' })
}

export async function downloadGalleryTheme(theme: GalleryTheme, format: GalleryDownload) {
  downloadBlob(await buildGalleryDownload(theme, format), galleryFilename(theme.id, format))
}
