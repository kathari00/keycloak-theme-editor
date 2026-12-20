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

// A review branch can preview an immutable fork commit without building or running the fork.
const syncConfig = JSON.parse(readFileSync(path.join(rootDir, 'tools', 'sync-keycloak-config.latest.json'), 'utf8')) as {
  repo: string
  tag: string
  targetDir: string
  loginPreviewOverlay?: { repo: string, commit: string }
}

async function applyLoginPreviewOverlay(): Promise<void> {
  const overlay = syncConfig.loginPreviewOverlay
  if (!overlay)
    return
  if (!/^[\w.-]+\/[\w.-]+$/.test(overlay.repo) || !/^[0-9a-f]{40}$/.test(overlay.commit))
    throw new Error('The login preview overlay must specify a GitHub repository and a full commit SHA')

  const files = [
    {
      source: 'base/login/template.ftl',
      destinations: [path.join(rootDir, syncConfig.targetDir, 'base/login/template.ftl'), path.join(themesRoot, 'base/login/template.ftl')],
    },
    {
      source: 'keycloak.v3/login/resources/css/styles.css',
      destinations: [path.join(themesRoot, 'v3/login/resources/css/styles.css')],
    },
  ]
  await Promise.all(files.map(async ({ source, destinations }) => {
    const url = `https://raw.githubusercontent.com/${overlay.repo}/${overlay.commit}/themes/src/main/resources/theme/${source}`
    const response = await fetch(url)
    if (!response.ok)
      throw new Error(`Could not load preview overlay ${source}: HTTP ${response.status}`)
    const content = await response.text()
    for (const destination of destinations)
      writeFileSync(destination, content)
  }))
  print(`Applied login preview overlay ${overlay.repo}@${overlay.commit}`)
}

// Keycloak ships theme-resources.ftl once, in the ThemeResourceProvider (services/), no longer in each theme.
// Themes import it, so the editor's renderer needs it next to the templates.
async function fetchThemeResources(): Promise<string> {
  const url = `https://raw.githubusercontent.com/${syncConfig.repo}/${syncConfig.tag}/services/src/main/resources/theme-resources/templates/theme-resources.ftl`
  for (let attempt = 1; ; attempt++) {
    const response = await fetch(url, { headers: { 'User-Agent': 'keycloak-theme-editor-sync' } })
    if (response.ok)
      return response.text()
    if (attempt >= 4 || (response.status !== 429 && response.status < 500))
      throw new Error(`Could not fetch ${url}: HTTP ${response.status}`)
    await new Promise(resolve => setTimeout(resolve, 2 ** attempt * 5 * 1000))
  }
}

fetchThemeResources().then(async (template) => {
  for (const theme of THEMES) {
    writeFileSync(path.join(themesRoot, theme.id, 'login', 'theme-resources.ftl'), template)
    print(`Copied theme-resources.ftl into ${theme.id}`)
  }
  await applyLoginPreviewOverlay()
}).catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}
`)
  process.exit(1)
})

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
