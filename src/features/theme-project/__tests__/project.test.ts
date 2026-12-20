import { unzipSync, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { buildFolderZipBlob, buildJarBytes } from '../../theme-export/jar-export-service'
import { importJarFile } from '../../theme-export/jar-import-service'
import { parseThemeProject, resolveThemeAppearance, THEME_PROJECT_PATH } from '../project'

const encode = (text: string) => new TextEncoder().encode(text)
const decode = (bytes: Uint8Array) => new TextDecoder().decode(bytes)
const project = parseThemeProject(JSON.stringify({
  version: 1,
  defaults: { primaryColor: '#1955aa', backgroundImage: 'img/shared.svg' },
  overrides: {
    login: { sourceThemeId: 'v3', layout: 'split', cardRadius: 6, backgroundImage: null },
    account: { parent: 'keycloak.v4' },
    admin: { parent: 'keycloak.v3', primaryColor: '#a51244' },
    email: { parent: 'keycloak', backgroundImage: null },
    welcome: { parent: 'base', backgroundImage: null },
  },
}))

const params = {
  themeName: 'demo',
  properties: 'parent=base\nstyles=css/styles.css',
  stylesCss: '.login { color: red; }',
  templateFtl: '',
  footerFtl: null,
  quickStartCss: '',
  messagesContent: '',
  payload: { generatedCss: '', uploadedFonts: [], uploadedBackgrounds: [], uploadedLogos: [], uploadedImages: [], appliedFavicon: undefined },
  project,
  projectArchiveFiles: {
    'common/resources/img/shared.svg': encode('<svg xmlns="http://www.w3.org/2000/svg"/>'),
    'email/html/empty.ftl': new Uint8Array(),
    'email/html/custom.ftl': encode(`<p>\${properties.kte_primaryColor}</p>`),
  },
}

describe('theme project version 1', () => {
  it('distinguishes inheritance, type overrides, and explicit removal', () => {
    expect(resolveThemeAppearance(project, 'account')).toEqual({ primaryColor: '#1955aa', backgroundImage: 'img/shared.svg' })
    expect(resolveThemeAppearance(project, 'admin')).toEqual({ primaryColor: '#a51244', backgroundImage: 'img/shared.svg' })
    expect(resolveThemeAppearance(project, 'login')).toEqual({ primaryColor: '#1955aa', backgroundImage: null })
  })

  it('rejects unknown project versions and invalid values', () => {
    expect(() => parseThemeProject('{"version":2}')).toThrow('Unsupported theme project version')
    expect(() => parseThemeProject('{"version":1,"defaults":{"backgroundImage":"img/../private.png"}}')).toThrow('image path')
    expect(() => parseThemeProject('{"version":1,"defaults":{"primaryColor":"blue"}}')).toThrow('hex color')
  })

  it('writes separate runtime files and preserves the editable project on re-import', async () => {
    const bytes = await buildJarBytes(params)
    const files = unzipSync(bytes)
    const read = (path: string) => decode(files[path])
    expect(JSON.parse(read(THEME_PROJECT_PATH))).toEqual(project)
    expect(files['META-INF/keycloak-theme-editor.json']).toBeUndefined()
    expect(JSON.parse(read('META-INF/keycloak-themes.json')).themes[0].types).toEqual(expect.arrayContaining(['login', 'admin', 'account', 'email', 'welcome', 'common']))
    expect(read('theme/demo/login/theme.properties')).toContain('styles=css/styles.css css/keycloak-project.css')
    expect(read('theme/demo/login/resources/css/keycloak-project.css')).toContain('--keycloak-bg-logo-url: none')
    expect(read('theme/demo/login/resources/css/keycloak-project.css')).toContain('--quickstart-border-radius: 6px')
    expect(read('theme/demo/account/resources/css/keycloak-project.css')).toContain('--quickstart-primary-color: #1955aa')
    expect(read('theme/demo/account/resources/css/keycloak-project.css')).not.toContain('--quickstart-border-radius')
    expect(read('theme/demo/admin/resources/css/keycloak-project.css')).toContain('--quickstart-primary-color: #a51244')
    expect(read('theme/demo/admin/resources/img/shared.svg')).toContain('<svg')
    expect(read('theme/demo/email/theme.properties')).toContain('kte_primaryColor=#1955aa')
    expect(read('theme/demo/email/html/custom.ftl')).toBe(`<p>\${properties.kte_primaryColor}</p>`)
    expect(files['theme/demo/email/resources/css/keycloak-project.css']).toBeUndefined()
    expect(read('theme/demo/welcome/resources/css/keycloak-project.css')).toContain('--keycloak-bg-logo-url: none')

    const imported = await importJarFile(new File([new Uint8Array(bytes)], 'demo.jar'))
    expect(imported.project).toEqual(project)
    expect(imported.layoutId).toBe('split')
    expect(imported.css).not.toContain('--keycloak-bg-logo-url')
    expect(imported.projectArchiveFiles?.['email/html/custom.ftl']).toBeDefined()
    expect(imported.projectArchiveFiles?.['email/html/empty.ftl']).toHaveLength(0)

    const replay = unzipSync(await buildJarBytes({ ...params, themeName: 'renamed', projectArchiveFiles: imported.projectArchiveFiles }))
    expect(decode(replay['theme/renamed/email/html/custom.ftl'])).toBe(`<p>\${properties.kte_primaryColor}</p>`)

    // Runtime data remains complete if the optional editable project descriptor is removed.
    delete files[THEME_PROJECT_PATH]
    const onlyRuntime = unzipSync(zipSync(files))
    expect(onlyRuntime['theme/demo/admin/resources/css/keycloak-project.css']).toBeDefined()
    expect(onlyRuntime['META-INF/keycloak-themes.json']).toBeDefined()
  })

  it('round-trips the folder ZIP and fails clearly if an image was not supplied', async () => {
    const folder = await buildFolderZipBlob(params)
    expect((await importJarFile(new File([folder], 'demo.zip'))).project).toEqual(project)
    await expect(buildJarBytes({ ...params, projectArchiveFiles: {} })).rejects.toThrow('img/shared.svg')
  })
})
