import type { ArchiveThemeType, ProjectArchiveFiles, ThemeProject } from './project'
import { readMessageProperty } from '../preview/lib/message-properties'
import { isArchiveThemeType, isSafeArchivePath, PROJECT_THEME_TYPES, resolveThemeAppearance, THEME_PROJECT_STYLES } from './project'
import { projectCssFor } from './project-css'

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function updateProperty(properties: string, key: string, value: string): string {
  const line = `${key}=${value}`
  const pattern = new RegExp(`^[ \\t]*${key}[ \\t]*[:=].*$`, 'm')
  return pattern.test(properties) ? properties.replace(pattern, () => line) : `${properties.trimEnd()}\n${line}\n`
}

export function projectArchiveFiles(params: {
  themeRoot: string
  files: Record<string, Uint8Array>
  project?: ThemeProject
  importedFiles?: ProjectArchiveFiles
  sourceArchiveName?: string
  themeName?: string
}): ArchiveThemeType[] {
  const { themeRoot, files, project, importedFiles = {}, sourceArchiveName, themeName } = params
  const types = new Set<ArchiveThemeType>(['login'])
  for (const [relative, bytes] of Object.entries(importedFiles)) {
    const type = relative.split('/')[0]
    if (!isSafeArchivePath(relative) || !isArchiveThemeType(type) || type === 'login')
      continue
    files[`${themeRoot}/${relative}`] = bytes
    types.add(type)
  }
  if (sourceArchiveName && themeName && sourceArchiveName !== themeName) {
    for (const type of types) {
      const file = `${themeRoot}/${type}/theme.properties`
      if (!files[file])
        continue
      const properties = decoder.decode(files[file])
      if (readMessageProperty(properties, 'import') === `common/${sourceArchiveName}`)
        files[file] = encoder.encode(updateProperty(properties, 'import', `common/${themeName}`))
    }
  }
  if (!project)
    return [...types]

  for (const type of PROJECT_THEME_TYPES) {
    const override = project.overrides[type]
    if (!types.has(type) && !override)
      continue
    const resourceRoot = `${themeRoot}/${type}/resources`
    const propertiesPath = `${themeRoot}/${type}/theme.properties`
    let properties = files[propertiesPath] ? decoder.decode(files[propertiesPath]) : ''
    if (!properties && !override?.parent)
      throw new Error(`Set a parent for the ${type} theme before exporting it`)
    types.add(type)
    if (override?.parent)
      properties = updateProperty(properties, 'parent', override.parent)
    const appearance = resolveThemeAppearance(project, type)
    for (const imagePath of [appearance.backgroundImage, appearance.logo]) {
      if (!imagePath)
        continue
      const local = `${resourceRoot}/${imagePath}`
      const shared = files[`${themeRoot}/common/resources/${imagePath}`]
      if (!files[local] && !shared)
        throw new Error(`Image ${imagePath} for ${type} is not in this project archive`)
      if (!files[local] && shared)
        files[local] = shared
    }
    if (type === 'email') {
      // Email templates can opt into these values via properties; there is no linked stylesheet.
      for (const [key, value] of Object.entries(appearance))
        properties = updateProperty(properties, `kte_${key}`, value ?? '')
    }
    else {
      const current = (readMessageProperty(properties, 'styles') ?? '').split(/\s+/).filter(path => path && path !== THEME_PROJECT_STYLES)
      const css = projectCssFor(type, appearance, { cardRadius: type === 'login' ? project.overrides.login?.cardRadius : undefined })
      if (css) {
        files[`${resourceRoot}/${THEME_PROJECT_STYLES}`] = encoder.encode(css)
        current.push(THEME_PROJECT_STYLES)
      }
      else if (files[`${resourceRoot}/${THEME_PROJECT_STYLES}`]) {
        // A runtime-only import may already contain this stylesheet without a project descriptor.
        current.push(THEME_PROJECT_STYLES)
      }
      if (css || readMessageProperty(properties, 'styles')?.includes(THEME_PROJECT_STYLES))
        properties = updateProperty(properties, 'styles', current.join(' '))
      // Stock console themes consume the optional logo from theme.properties.
      if ((type === 'account' || type === 'admin') && appearance.logo !== undefined)
        properties = updateProperty(properties, 'logo', appearance.logo ?? '')
    }
    files[propertiesPath] = encoder.encode(properties)
  }
  return [...types]
}
