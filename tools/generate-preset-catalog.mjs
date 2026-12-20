import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'

const root = new URL('../', import.meta.url)
const title = 'Keycloak login branding presets'

export function renderCatalog(entries) {
  if (!Array.isArray(entries) || entries.length < 1)
    throw new Error('Provide at least one preset')
  const seen = new Set()
  const files = new Map()
  const manifest = entries.map(({ id, label, primaryColor }) => {
    if (typeof id !== 'string' || !/^[a-z][a-z0-9-]{0,39}$/.test(id) || seen.has(id)
      || typeof label !== 'string' || !/^[a-z0-9][a-z0-9 -]{0,59}$/i.test(label)
      || typeof primaryColor !== 'string' || !/^#[0-9a-f]{6}$/i.test(primaryColor))
      throw new Error('Invalid or duplicate preset')
    seen.add(id)
    const color = primaryColor.toUpperCase()
    const rgb = color.slice(1).match(/../g).map((part) => {
      const srgb = Number.parseInt(part, 16) / 255
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
    })
    const foreground = rgb[0] * 0.2126 + rgb[1] * 0.7152 + rgb[2] * 0.0722 > Math.sqrt(0.0525) - 0.05 ? '0%' : '100%'
    const css = `${id}.css`
    const json = `${id}.json`
    files.set(json, `${JSON.stringify({ version: 1, primaryColor: color }, null, 2)}\n`)
    files.set(css, `:root, :root.pf-v6-theme-dark {
  --quickstart-primary-color: ${color};
  --quickstart-primary-color-light: ${color};
  --quickstart-primary-color-dark: ${color};
  --quickstart-primary-invert-l: ${foreground};
}
`)
    return { id, label, primaryColor: color, json, css }
  })
  files.set('index.json', `${JSON.stringify({ version: 1, presets: manifest }, null, 2)}\n`)
  const list = manifest.map(({ label, css, json, primaryColor }) => `    <li><strong>${label}</strong> <code>${primaryColor}</code> · <a href="${json}" download>Quick Theme preset</a> · <a href="${css}" download>CSS</a></li>`).join('\n')
  files.set('index.html', `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<h1>${title}</h1>
<p>Download a Quick Theme preset for the editor, or CSS for a theme that supports the shared login tokens.</p>
<ul>
${list}
</ul>
</html>
`)
  return files
}

async function main() {
  const entries = JSON.parse(await readFile(new URL('presets/catalog.json', root), 'utf8'))
  const files = renderCatalog(entries)
  const output = new URL('public/presets/', root)
  const check = process.argv.includes('--check')
  if (!check)
    await mkdir(output, { recursive: true })
  for (const [name, content] of files) {
    const path = new URL(name, output)
    if (check) {
      if (await readFile(path, 'utf8') !== content)
        throw new Error(`Outdated catalog file: ${name}`)
    }
    else {
      await writeFile(path, content)
    }
  }
  const stale = (await readdir(output)).filter(name => !files.has(name))
  if (stale.length)
    throw new Error(`Remove stale catalog files: ${stale.join(', ')}`)
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  await main()
