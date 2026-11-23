/**
 * Prepares the `latest` build: Keycloak's main branch with its themes as they are.
 *
 * Syncs the templates of main and the nightly snapshot jars, then replaces the
 * editor's adapted themes (public/keycloak-dev-resources/themes) with Keycloak's
 * own login themes from the snapshot jar, so the previews show them unchanged.
 *
 * Changes tracked files; meant for CI or a throwaway checkout.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { unzipSync } from 'fflate'

const rootDir = process.cwd()
const THEMES = [
  { id: 'base', upstream: 'base', name: 'Keycloak Base', description: 'Keycloak base theme from the main branch' },
  { id: 'v3', upstream: 'keycloak.v3', name: 'Keycloak v3', description: 'Keycloak v3 theme from the main branch' },
]

function print(line: string) {
  process.stdout.write(`${line}\n`)
}

const sync = spawnSync('npx', ['--no-install', 'tsx', 'tools/sync-keycloak.ts'], {
  stdio: 'inherit',
  shell: process.platform === 'win32',
  env: { ...process.env, KEYCLOAK_SYNC_CONFIG: 'tools/sync-keycloak-config.latest.json' },
})
if (sync.status !== 0)
  process.exit(sync.status ?? 1)

const cacheDir = path.join(rootDir, 'node_modules', '.cache', 'sync-keycloak')
const jarName = readdirSync(cacheDir)
  .filter(name => /^keycloak-themes-999\.0\.0-.+\.jar$/.test(name))
  .sort()
  .at(-1)
if (!jarName)
  throw new Error(`No keycloak-themes snapshot jar in ${cacheDir}`)

const prefixes = THEMES.map(theme => `theme/${theme.upstream}/login/`)
const entries = unzipSync(new Uint8Array(readFileSync(path.join(cacheDir, jarName))), {
  filter: file => prefixes.some(prefix => file.name.startsWith(prefix)) && !file.name.endsWith('/'),
})

const themesRoot = path.join(rootDir, 'public', 'keycloak-dev-resources', 'themes')
rmSync(themesRoot, { recursive: true, force: true })
for (const theme of THEMES) {
  const prefix = `theme/${theme.upstream}/login/`
  let count = 0
  for (const [name, bytes] of Object.entries(entries)) {
    if (!name.startsWith(prefix))
      continue
    const target = path.join(themesRoot, theme.id, 'login', name.slice(prefix.length))
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, bytes)
    count++
  }
  print(`Copied ${count} files of ${theme.upstream} from ${jarName} to ${path.relative(rootDir, path.join(themesRoot, theme.id))}`)
}

// Keycloak serves a resource the theme lacks from its parent (v3 has no social icons of its own);
// the editor serves each theme's folder as is, so fill in the parent's resources.
const baseResources = 'theme/base/login/resources/'
for (const theme of THEMES.filter(theme => theme.id !== 'base')) {
  for (const [name, bytes] of Object.entries(entries)) {
    if (!name.startsWith(baseResources))
      continue
    const target = path.join(themesRoot, theme.id, 'login', 'resources', name.slice(baseResources.length))
    if (existsSync(target))
      continue
    mkdirSync(path.dirname(target), { recursive: true })
    writeFileSync(target, bytes)
  }
}

const themesJson = {
  themes: THEMES.map(theme => ({
    id: theme.id,
    name: theme.name,
    description: theme.description,
    defaultAssets: [],
    supportsLayoutSelection: true,
  })),
}
writeFileSync(path.join(themesRoot, 'themes.json'), `${JSON.stringify(themesJson, null, 2)}\n`)
