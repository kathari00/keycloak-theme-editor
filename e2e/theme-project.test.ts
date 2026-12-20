import { Buffer } from 'node:buffer'
import { expect, test } from '@playwright/test'
import { openApp, openImportDialog, prepareAppTest } from './helpers/app'
import { downloadJarArchive, readZipText } from './helpers/export'

test('one project file resolves a shared color and separate type overrides', async ({ page }) => {
  await prepareAppTest(page)
  await openApp(page)
  await openImportDialog(page)
  const dialog = page.getByRole('dialog', { name: 'Import Theme' })
  await dialog.locator('input[type="file"]').setInputFiles({
    name: 'keycloak-theme-project.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({
      version: 1,
      defaults: { primaryColor: '#1955aa', backgroundImage: null },
      overrides: { login: { layout: 'split', cardRadius: 6 }, admin: { parent: 'keycloak.v3', primaryColor: '#a51244' } },
    })),
  })
  await dialog.getByRole('button', { name: 'Import Project JSON' }).click()
  await expect(dialog.getByText('Theme project imported')).toBeVisible()
  await dialog.getByRole('button', { name: 'Close', exact: true }).click()
  const layout = page.getByLabel('Select a layout')
  await expect(layout).toHaveValue('split')
  const themeName = 'project-test'
  const exported = await downloadJarArchive(page, themeName)
  const root = `theme/${themeName}`
  expect(readZipText(exported.files, `${root}/login/resources/css/keycloak-project.css`)).toContain('--quickstart-primary-color: #1955aa')
  expect(readZipText(exported.files, `${root}/login/resources/css/keycloak-project.css`)).toContain('--quickstart-border-radius: 6px')
  expect(readZipText(exported.files, `${root}/admin/resources/css/keycloak-project.css`)).toContain('--quickstart-primary-color: #a51244')
  expect(JSON.parse(readZipText(exported.files, 'META-INF/keycloak-themes.json')).themes[0].types).toEqual(['login', 'admin'])
  expect(exported.files['META-INF/keycloak-theme-editor.json']).toBeUndefined()
})
