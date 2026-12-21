import assert from 'node:assert/strict'
import { Buffer } from 'node:buffer'
import { spawnSync } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import process from 'node:process'
// eslint-disable-next-line test/no-import-node-test -- Standalone packer test also runs without Vitest.
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'
import { strFromU8, unzipSync } from 'fflate'

const packer = fileURLToPath(new URL('../pack-theme.mjs', import.meta.url))
const pack = (...args) => spawnSync(process.execPath, [packer, ...args], { encoding: 'utf8' })

async function fixture(t) {
  const dir = await mkdtemp(join(tmpdir(), 'theme-pack-test-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const source = join(dir, 'acme-login')
  await mkdir(join(source, 'login', 'resources', 'css'), { recursive: true })
  await mkdir(join(source, 'common', 'resources'), { recursive: true })
  await writeFile(join(source, 'login', 'theme.properties'), 'parent=keycloak.v3\nstyles=css/acme.css\n')
  await writeFile(join(source, 'login', 'template.ftl'), '<#macro marker>Grüße aus FreeMarker</#macro>\n')
  await writeFile(join(source, 'login', 'resources', 'css', 'acme.css'), ':root { --acme-color: #235272; }\n')
  await writeFile(join(source, 'common', 'resources', 'asset.bin'), new Uint8Array([0, 0xFF, 0x7F]))
  await writeFile(join(source, 'kc-page.ts'), 'editor-only fixture')
  return { dir, source }
}

test('packages an installed theme structure without changing templates or assets', async (t) => {
  const { dir, source } = await fixture(t)
  const output = join(dir, 'dist', 'acme.jar')
  const first = pack(source, output)
  assert.equal(first.status, 0, first.stderr)
  const files = unzipSync(await readFile(output))
  assert.deepEqual(JSON.parse(strFromU8(files['META-INF/keycloak-themes.json'])), {
    themes: [{ name: 'acme-login', types: ['login', 'common'] }],
  })
  for (const relativePath of ['login/theme.properties', 'login/template.ftl', 'login/resources/css/acme.css', 'common/resources/asset.bin']) {
    assert.deepEqual(Buffer.from(files[`theme/acme-login/${relativePath}`]), await readFile(join(source, relativePath)))
  }
  assert.equal(Object.keys(files).some(path => path.endsWith('kc-page.ts')), false)
  assert.notEqual(pack(source, output).status, 0, 'must not overwrite an existing artifact')
})

test('rejects partial theme types and source symlinks', async (t) => {
  const { dir, source } = await fixture(t)
  const output = join(dir, 'dist', 'acme.jar')
  await mkdir(join(source, 'email'))
  assert.match(pack(source, output).stderr, /Missing email\/theme\.properties/)
  await rm(join(source, 'email'), { recursive: true })
  if (process.platform !== 'win32') {
    await symlink(join(dir, 'outside.txt'), join(source, 'login', 'resource.txt'))
    assert.match(pack(source, output).stderr, /Expected a regular theme file or directory/)
  }
})
