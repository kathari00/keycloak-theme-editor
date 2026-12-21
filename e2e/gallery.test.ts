import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

test('offers one base per framework, with configuration left to Keycloak', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Theme gallery' })).toBeVisible()
  await expect(page.getByRole('article')).toHaveCount(3)
  for (const name of ['Keycloak', 'IBM Carbon', 'Bootstrap']) {
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    const preview = page.getByRole('link', { name: `Open ${name} sign-in preview` })
    await expect.poll(() => preview.getByRole('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1100)
  }
  await expect(page.getByText('Split', { exact: true })).toHaveCount(0)
  await expect(page.getByText('Horizontal', { exact: true })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Preset JSON' })).toHaveCount(0)
  await expect(page.getByRole('link', { name: /Classic editor/ })).not.toBeVisible()
  await page.getByRole('button', { name: 'Using these themes' }).click()
  await expect(page.getByRole('link', { name: /Classic editor/ })).toHaveAttribute('href', './editor.html')

  await page.setViewportSize({ width: 390, height: 844 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})

test('downloads identical unconfigured theme files as JAR and source ZIP', async ({ page }) => {
  await page.goto('/')
  for (const [title, id, cssMarker] of [
    ['Keycloak', 'keycloak-native', ''],
    ['IBM Carbon', 'ibm-carbon', '.cds--btn'],
    ['Bootstrap', 'bootstrap', '--bs-primary'],
  ]) {
    const card = page.getByRole('article', { name: title, exact: true })
    const get = async (label: string, filename: string) => {
      const [download] = await Promise.all([
        page.waitForEvent('download'),
        card.getByRole('button', { name: label }).click(),
      ])
      expect(download.suggestedFilename()).toBe(filename)
      return unzipSync(await readFile(await download.path()))
    }
    const jar = await get('Download JAR', `${id}.jar`)
    const source = await get('Source ZIP', `${id}-source.zip`)
    expect(JSON.parse(strFromU8(jar['META-INF/keycloak-themes.json']))).toEqual({ themes: [{ name: id, types: ['login'] }] })
    expect(Object.keys(jar).sort()).toEqual(['META-INF/keycloak-themes.json', ...Object.keys(source).map(name => `theme/${name}`)].sort())
    for (const [path, data] of Object.entries(source))
      expect(jar[`theme/${path}`]).toEqual(data)

    const properties = strFromU8(jar[`theme/${id}/login/theme.properties`])
    expect(properties).toContain(id === 'keycloak-native' ? 'parent=keycloak.v3' : 'parent=base')
    const stylesheet = jar[`theme/${id}/login/resources/css/styles.css`]
    if (!cssMarker) {
      expect(stylesheet).toBeUndefined()
      continue
    }
    const css = strFromU8(stylesheet)
    expect(css).toContain(cssMarker)
    expect(css).not.toMatch(/--quickstart-layout-[\w-]+\s*:/)
    expect(css).not.toMatch(/@import\s[^;]*(?:https?:|\/\/)/i)
  }
})
