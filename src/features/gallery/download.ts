import type { GalleryDownload, GalleryTheme } from './catalog'
import { strToU8, zipSync } from 'fflate'
import { buildBrandingTokens, serializeBrandingPreset } from '../editor/components/shared-branding/preset'
import { downloadBlob } from '../theme-export/jar-export-service'
import { generateKeycloakThemesJson } from '../theme-export/theme-file-assembler'
import { galleryFilename } from './catalog'
import nativeLoginCss from './v3-login.css?raw'

const themeProperties = 'parent=keycloak.v3\nstyles=css/styles.css\n'

// Upstream v3 exposes these PatternFly classes but not the fork's data hooks.
// Match only the native wrapper with a direct brand and main, not arbitrary FTL.
const portableLoginCss = nativeLoginCss
  .replace('[data-kc-part="container"]', ':has(> #kc-header)')
  .replaceAll('[data-kc-part="card"]', ':is([data-kc-part="card"], main.pf-v6-c-login__main)')

export function buildGalleryDownload(theme: GalleryTheme, format: GalleryDownload): Blob {
  if (format === 'preset') {
    return new Blob([serializeBrandingPreset(theme.branding)], { type: 'application/json' })
  }

  // Compiled from the portable preset with the same token code as Quick Theme.
  // The reviewed v3 stylesheet is shipped so the JAR does not depend on the fork.
  const tokens = Object.entries(buildBrandingTokens(theme.branding))
    .map(([name, value]) => `  ${name}: ${value};`)
    .join('\n')
  const themeRoot = `${format === 'jar' ? 'theme/' : ''}${theme.id}`
  const files: Record<string, Uint8Array> = {
    [`${themeRoot}/login/theme.properties`]: strToU8(themeProperties),
    [`${themeRoot}/login/resources/css/styles.css`]: strToU8(`${portableLoginCss}\n:root {\n${tokens}\n}\n`),
  }
  if (format === 'jar')
    files['META-INF/keycloak-themes.json'] = strToU8(generateKeycloakThemesJson(theme.id))
  const bytes = new Uint8Array(zipSync(files))
  return new Blob([bytes], { type: format === 'jar' ? 'application/java-archive' : 'application/zip' })
}

export function downloadGalleryTheme(theme: GalleryTheme, format: GalleryDownload) {
  downloadBlob(buildGalleryDownload(theme, format), galleryFilename(theme.id, format))
}
