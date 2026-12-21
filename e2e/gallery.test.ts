import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'
import { strFromU8, unzipSync } from 'fflate'

test('offers five curated themes, filters by framework and keeps the classic editor linked', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Theme gallery' })).toBeVisible()
  await expect(page.getByRole('heading', { name: /Carbon Split|Bootstrap Flatly|Juniper|Terracotta|Midnight/ })).toHaveCount(5)
  await expect(page.getByRole('link', { name: 'Classic editor' })).toHaveAttribute('href', './editor.html')
  const preview = page.getByRole('link', { name: 'Open Midnight sign-in preview' })
  await expect(preview).toHaveAttribute('href', './gallery/midnight.webp')
  await expect.poll(() => preview.getByRole('img').evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1100)

  const framework = page.getByRole('combobox', { name: 'Filter by framework' })
  await framework.selectOption('carbon')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Carbon Split' })).toBeVisible()
  await framework.selectOption('bootstrap')
  await expect(page.getByRole('article')).toHaveCount(1)
  await expect(page.getByRole('heading', { name: 'Bootstrap Flatly' })).toBeVisible()
  await framework.selectOption('keycloak')
  await expect(page.getByRole('article')).toHaveCount(3)
  await framework.selectOption('all')
  await expect(page.getByRole('article')).toHaveCount(5)
  await page.setViewportSize({ width: 390, height: 844 })
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
})

test('downloads a portable preset, a source folder and an installable JAR from one theme', async ({ page }) => {
  await page.goto('/')
  const title = page.getByRole('article', { name: 'Midnight' })
  const get = async (label: string, filename: string) => {
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      title.getByRole('button', { name: label }).click(),
    ])
    expect(download.suggestedFilename()).toBe(filename)
    const file = await download.path()
    expect(file).toBeTruthy()
    return readFile(file!)
  }
  const preset = JSON.parse((await get('Preset JSON', 'midnight-preset.json')).toString())
  expect(preset).toMatchObject({ version: 2, branding: { layout: 'split', primaryColor: '#2A50AF' } })
  const source = unzipSync(await get('Source ZIP', 'midnight-source.zip'))
  const jar = unzipSync(await get('Download JAR', 'midnight.jar'))
  expect(JSON.parse(strFromU8(jar['META-INF/keycloak-themes.json']))).toEqual({ themes: [{ name: 'midnight', types: ['login'] }] })
  expect(strFromU8(jar['theme/midnight/login/theme.properties'])).toContain('parent=')
  const relativePath = 'midnight/login/resources/css/styles.css'
  expect(jar[`theme/${relativePath}`]).toEqual(source[relativePath])
  expect(strFromU8(jar[`theme/${relativePath}`])).toContain('--quickstart-layout-areas: "header main"')
})

test('ships real Carbon and Bootstrap CSS in both download formats', async ({ page }) => {
  await page.goto('/')
  for (const [title, id, cssMarker] of [
    ['Carbon Split', 'carbon-split', '.cds--btn'],
    ['Bootstrap Flatly', 'bootstrap-flatly', '--bs-primary'],
  ]) {
    const card = page.getByRole('article', { name: title })
    await expect(card.getByRole('button', { name: 'Preset JSON' })).toHaveCount(0)
    const preview = card.getByRole('img')
    await expect.poll(() => preview.evaluate(image => (image as HTMLImageElement).naturalWidth)).toBe(1100)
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
    const stylesheet = `${id}/login/resources/css/styles.css`
    const css = strFromU8(jar[`theme/${stylesheet}`])
    expect(css).toContain(cssMarker)
    expect(css).not.toMatch(/@import\s[^;]*(?:https?:|\/\/)/i)
    expect(jar[`theme/${stylesheet}`]).toEqual(source[stylesheet])
  }
})
