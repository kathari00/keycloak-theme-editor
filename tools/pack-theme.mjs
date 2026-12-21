import { lstat, mkdir, readdir, readFile, realpath, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import process from 'node:process'
import { zipSync } from 'fflate'

const types = ['login', 'account', 'admin', 'email', 'welcome', 'common']
const fixedTime = new Date(2000, 0, 1)

async function collect(folder, prefix, files) {
  const entries = await readdir(folder, { withFileTypes: true })
  entries.sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1)
  for (const entry of entries) {
    if (entry.name.startsWith('.'))
      continue
    if (entry.name.includes('\\'))
      throw new Error(`Not a portable theme file name: ${entry.name}`)
    const source = join(folder, entry.name)
    const destination = `${prefix}/${entry.name}`
    if (entry.isDirectory())
      await collect(source, destination, files)
    else if (entry.isFile())
      files[destination] = await readFile(source)
    else
      throw new Error(`Expected a regular theme file or directory: ${source}`)
  }
}

async function main(args) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    process.stdout.write('Usage: npm run pack:theme -- <theme-folder> <output.jar>\n')
    return
  }
  if (args.length !== 2)
    throw new Error('Usage: npm run pack:theme -- <theme-folder> <output.jar>')

  const source = await realpath(args[0])
  const name = basename(resolve(args[0]))
  const output = resolve(args[1])
  if (!/^[a-z0-9][\w.-]*$/i.test(name))
    throw new Error(`Unsupported theme name: ${name}`)
  if (extname(output).toLowerCase() !== '.jar')
    throw new Error('The output filename must end in .jar')
  if (!(await lstat(source)).isDirectory())
    throw new Error('Expected a Keycloak theme directory')

  const fileTypes = []
  const files = Object.create(null)
  const children = await readdir(source, { withFileTypes: true })
  for (const type of types) {
    const child = children.find(entry => entry.name === type)
    if (!child)
      continue
    if (!child.isDirectory())
      throw new Error(`Expected a theme directory: ${join(source, type)}`)
    const prefix = `theme/${name}/${type}`
    await collect(join(source, type), prefix, files)
    if (type !== 'common' && !files[`${prefix}/theme.properties`])
      throw new Error(`Missing ${type}/theme.properties`)
    fileTypes.push(type)
  }
  if (!fileTypes.some(type => type !== 'common'))
    throw new Error('No Keycloak theme type found (for example login/theme.properties)')

  files['META-INF/keycloak-themes.json'] = new TextEncoder().encode(JSON.stringify({ themes: [{ name, types: fileTypes }] }, null, 2))
  const jar = zipSync(files, { level: 6, mtime: fixedTime })
  const outputParent = dirname(output)
  await mkdir(outputParent, { recursive: true })
  const outputRelative = relative(source, join(await realpath(outputParent), basename(output)))
  if (outputRelative !== '..' && !outputRelative.startsWith(`..${sep}`) && !isAbsolute(outputRelative))
    throw new Error('Write the JAR outside the source theme folder')
  await writeFile(output, jar, { flag: 'wx' })
  process.stdout.write(`Packed ${name} (${fileTypes.join(', ')}) → ${output}\n`)
}

main(process.argv.slice(2)).catch((error) => {
  console.error(error instanceof Error ? error.message : String(error))
  process.exitCode = 1
})
