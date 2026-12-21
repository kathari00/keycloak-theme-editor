import { Buffer } from 'node:buffer'
import { readFile } from 'node:fs/promises'
import process from 'node:process'
import { expect, test } from '@playwright/test'
import { openApp, prepareAppTest } from './helpers/app'
import { expectPreviewStyleToContain, getPreviewFrame } from './helpers/preview'

test('v3 Quick Start round-trips the shared layout and appearance preset', async ({ page }) => {
  test.skip(process.env.VITE_KEYCLOAK_CHANNEL !== 'latest', 'The shared panel targets v3.')
  await prepareAppTest(page)
  await openApp(page)
  await page.getByLabel('Select a style').selectOption('v3')
  const layout = page.getByTestId('quick-theme-layout')
  const primary = page.getByTestId('quick-theme-hex')
  const file = page.getByTestId('quick-theme-preset-file')
  const preset = {
    version: 2,
    branding: {
      layout: 'split',
      primaryColor: '#315b82',
      secondaryColor: '#aabbcc',
      backgroundColor: '#dceeff',
      cardRadius: 'pill',
      cardShadow: 'strong',
      fontFamily: 'monospace',
      headingFontFamily: 'serif',
    },
  }
  await expect(primary).toBeVisible()
  await file.setInputFiles({
    name: 'from-keycloak.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(preset)),
  })
  await expect(layout).toHaveValue('split')
  await expect(primary).toHaveValue('#315b82')
  await expect(page.getByTestId('quick-theme-card-radius')).toHaveValue('pill')
  const frame = await getPreviewFrame(page)
  await expectPreviewStyleToContain(frame, '#preview-layout-css', 'Split screen')
  await expectPreviewStyleToContain(frame, '#preview-quick-start-overrides', '--quickstart-primary-color-light: #315b82')

  const pendingDownload = page.waitForEvent('download')
  await page.getByTestId('quick-theme-preset-export').click()
  const download = await pendingDownload
  const path = await download.path()
  if (!path)
    throw new Error('The preset export did not create a file.')
  expect(JSON.parse(await readFile(path, 'utf8'))).toEqual(preset)

  await file.setInputFiles({
    name: 'legacy-clear-color.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ version: 1, primaryColor: null })),
  })
  await expect(primary).toHaveValue('')
  await expect(layout).toHaveValue('split')
})
