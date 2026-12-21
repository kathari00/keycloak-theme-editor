import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import process from 'node:process'

async function main() {
  const config = JSON.parse(await readFile(new URL('./shared-branding-source.json', import.meta.url), 'utf8'))
  const destination = new URL('../src/features/editor/components/shared-branding/', import.meta.url)
  const files = ['SharedBrandingPanel.tsx', 'preset.ts', 'shared-branding.css']
  const check = process.argv.includes('--check')

  if (!/^[a-f0-9]{40}$/.test(config.commit))
    throw new Error('Shared branding must be pinned to a Git commit')

  const shared = files.map(name => ({
    source: `js/apps/admin-ui/src/realm-settings/themes/shared-branding/${name}`,
    local: new URL(name, destination),
    hash: config.files[name],
  }))
  shared.push({
    source: 'themes/src/main/resources/theme/keycloak.v3/login/resources/css/styles.css',
    local: new URL('../src/features/gallery/v3-login.css', import.meta.url),
    hash: config.loginCss,
  })

  for (const { source, local, hash } of shared) {
    let data
    if (check) {
      data = await readFile(local)
    }
    else {
      const url = `https://raw.githubusercontent.com/kathari00/keycloak/${config.commit}/${source}`
      const response = await fetch(url)
      if (!response.ok)
        throw new Error(`Could not retrieve ${source}: ${response.status}`)
      data = Buffer.from(await response.arrayBuffer())
    }
    if (createHash('sha256').update(data).digest('hex') !== hash)
      throw new Error(`${source} differs from the pinned shared branding source`)
    if (!check)
      await writeFile(local, data)
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
