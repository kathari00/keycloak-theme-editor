import { describe, expect, it } from 'vitest'
import { generateAppliedAssetsCSS, generateExportAppliedCSS } from '../../assets/font-css-generator'
import { NONE_ASSET_ID } from '../../assets/types'
import { usesLoginBackgroundToken } from '../../keycloak-theme/background-token'
import { parseAppliedAssetsFromCss } from '../css-export-utils'
import { collectThemeCssImages } from '../theme-css-resources'

const image = {
  id: 'bg',
  name: 'custom.svg',
  category: 'background' as const,
  mimeType: 'image/svg+xml',
  base64Data: 'PHN2Zy8+',
  size: 6,
  createdAt: 0,
}

describe('native login backgrounds', () => {
  it('detects the shared longhand consumer without treating legacy shorthand as native', () => {
    expect(usesLoginBackgroundToken('body{background-image:var(--keycloak-bg-logo-url, url(../img/a.svg))}')).toBe(true)
    expect(usesLoginBackgroundToken('body{background:var(--keycloak-bg-logo-url) center}')).toBe(false)
  })

  it('leaves the default alone, writes just one override, and round-trips none', () => {
    expect(generateAppliedAssetsCSS({}, [], true)).toBe('')
    const preview = generateAppliedAssetsCSS({ background: 'bg' }, [image], true)
    expect(preview).toContain('--keycloak-bg-logo-url: url("data:image/svg+xml;')
    expect(preview).not.toContain('body')
    expect(preview).not.toContain('--quickstart-')
    const exported = generateExportAppliedCSS({ background: 'bg' }, [image], true)
    expect(exported).toContain('--keycloak-bg-logo-url: url("../img/backgrounds/custom.svg");')
    expect(parseAppliedAssetsFromCss(exported, [image]).applied.background).toBe('bg')
    const removed = generateExportAppliedCSS({ background: NONE_ASSET_ID }, [image], true)
    expect(removed).toContain('--keycloak-bg-logo-url: none;')
    expect(parseAppliedAssetsFromCss(removed + exported, [image]).applied.background).toBe(NONE_ASSET_ID)
  })

  it('finds the default image in CSS, not hardcoded metadata', () => {
    expect(collectThemeCssImages({
      'css/styles.css': `
        :root { --keycloak-logo-url: var(--quickstart-logo-url, url('../img/brand.svg')); }
        body { background-image: var(--keycloak-bg-logo-url, url("../img/default.svg")); }
        .ignored { background-image: url("https://remote.test/img/logo.svg"), url("../../outside.svg"), url("data:image/png;base64,abc"); }
      `,
    })).toEqual(['img/brand.svg', 'img/default.svg'])
  })
})
