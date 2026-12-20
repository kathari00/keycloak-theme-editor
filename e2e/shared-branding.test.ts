import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, test } from '@playwright/test'
import { openApp, prepareAppTest } from './helpers/app'
import { expectPreviewStyleToContain, getPreviewFrame } from './helpers/preview'

test('v3 Quick Start round-trips the shared branding preset and clears the override', async ({ page }) => {
  test.skip(process.env.VITE_KEYCLOAK_CHANNEL !== 'latest', 'The shared panel targets v3.')
  await prepareAppTest(page)
  await openApp(page)
  await page.getByLabel('Select a style').selectOption('v3')

  const primary = page.getByLabel('Primary color', { exact: true })
  await expect(primary).toBeVisible()
  await page.getByTestId('quick-theme-preset-file').setInputFiles({
    name: 'from-keycloak.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, primaryColor: '#315b82' })),
  })
  await expect(primary).toHaveValue('#315b82')
  const frame = await getPreviewFrame(page)
  await expectPreviewStyleToContain(frame, '#preview-quick-start-overrides', '--quickstart-primary-color: #315b82')

  const pendingDownload = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export preset' }).click()
  const download = await pendingDownload
  const path = await download.path()
  if (path === null) throw new Error('The preset export did not create a file.')
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual({ version: 1, primaryColor: '#315b82' })

  await page.getByRole('button', { name: 'Use inherited color' }).click()
  await expect(primary).toHaveValue('')
  await expect.poll(async () => (await frame.locator('#preview-quick-start-overrides').allTextContents()).join('')).not.toContain('#315b82')
  await expect(page.getByLabel('Background color value')).toBeVisible()
})
