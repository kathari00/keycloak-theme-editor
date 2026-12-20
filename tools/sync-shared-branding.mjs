import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'

const config = JSON.parse(await readFile(new URL('./shared-branding-source.json', import.meta.url), 'utf8'))
const destination = new URL('../src/features/editor/components/shared-branding/', import.meta.url)
const files = ['SharedBrandingPanel.tsx', 'preset.ts', 'shared-branding.css']
const check = process.argv.includes('--check')

if (!/^[a-f0-9]{40}$/.test(config.commit))
  throw new Error('Shared branding must be pinned to a Git commit')

for (const name of files) {
  const local = new URL(name, destination)
  let data
  if (check) {
    data = await readFile(local)
  }
  else {
    const url = `https://raw.githubusercontent.com/kathari00/keycloak/${config.commit}/js/apps/admin-ui/src/realm-settings/themes/shared-branding/${name}`
    const response = await fetch(url)
    if (!response.ok)
      throw new Error(`Could not retrieve ${name}: ${response.status}`)
    data = Buffer.from(await response.arrayBuffer())
  }
  if (createHash('sha256').update(data).digest('hex') !== config.files[name])
    throw new Error(`${name} differs from the pinned shared branding source`)
  if (!check)
    await writeFile(local, data)
}
