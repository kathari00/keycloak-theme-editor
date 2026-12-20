import type { DirectoryWriteParams, JarBuildParams } from './types'
import { LEGACY_EDITOR_METADATA_FILENAME } from './reimport-hints'
import { assembleThemeFiles } from './theme-file-assembler'

const FILE_STREAM_CLOSE_TIMEOUT_MS = 4000

/** Convert flat path→data map to fflate's nested directory structure */
function buildNestedZipData(files: Record<string, Uint8Array>): Record<string, any> {
  const root: Record<string, any> = Object.create(null)
  for (const [path, data] of Object.entries(files)) {
    const parts = path.split('/')
    let current = root
    for (let i = 0; i < parts.length - 1; i++) {
      const dir = parts[i]
      if (!current[dir]) {
        current[dir] = Object.create(null)
      }
      current = current[dir]
    }
    current[parts[parts.length - 1]] = [data, { level: 0 }]
  }
  return root
}

/**
 * Build a complete Keycloak theme JAR as raw bytes. Environment-agnostic (no
 * Blob) so it can run in Node as well as the browser - see
 * `tools/build-theme-fixture.ts` for the Node caller.
 */
export async function buildJarBytes(params: JarBuildParams): Promise<Uint8Array> {
  const { themeName, extraBlobs, ...rest } = params
  const { zipSync } = await import('fflate')

  const files = await assembleThemeFiles(
    { ...rest, themeName, extraBlobs },
    `theme/${themeName}`,
    'META-INF/',
  )

  const nested = buildNestedZipData(files)
  return zipSync(nested)
}

/** Build a complete Keycloak theme JAR as a Blob */
export async function buildJarBlob(params: JarBuildParams): Promise<Blob> {
  const zipped = await buildJarBytes(params)
  return new Blob([new Uint8Array(zipped) as BlobPart], { type: 'application/java-archive' })
}

/** Build a ZIP blob from DirectoryWriteParams (for folder-as-zip download) */
export async function buildFolderZipBlob(params: DirectoryWriteParams): Promise<Blob> {
  const { themeName, ...rest } = params
  const { zipSync } = await import('fflate')

  const files = await assembleThemeFiles(
    { ...rest, themeName },
    themeName,
    `${themeName}/META-INF/`,
  )

  const nested = buildNestedZipData(files)
  const zipped = zipSync(nested)
  return new Blob([new Uint8Array(zipped) as BlobPart], { type: 'application/zip' })
}

/** Trigger a Blob download via anchor element */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  requestAnimationFrame(() => URL.revokeObjectURL(url))
}

/**
 * Try to save via File System Access API.
 * Returns `saved` when the file is written, `cancelled` when user aborts,
 * and `unavailable` when the browser does not support the picker API.
 */
export async function saveWithFilePicker(
  blob: Blob,
  suggestedName: string,
  types: { description: string, accept: Record<string, string[]> }[],
): Promise<'saved' | 'cancelled' | 'unavailable'> {
  if (!('showSaveFilePicker' in window))
    return 'unavailable'

  try {
    const fileHandle = await (window as any).showSaveFilePicker({ suggestedName, types })
    const writable = await fileHandle.createWritable()
    await writable.write(blob)
    await closeWritableStream(writable)
    return 'saved'
  }
  catch (err) {
    if ((err as Error).name === 'AbortError')
      return 'cancelled'
    throw err
  }
}

/** Write all theme files to a directory via File System Access API */
export async function writeToDirectory(
  dirHandle: FileSystemDirectoryHandle,
  params: DirectoryWriteParams,
): Promise<void> {
  const { themeName, ...rest } = params

  const files = await assembleThemeFiles(
    { ...rest, themeName },
    themeName,
    `${themeName}/META-INF/`,
  )

  for (const [path, data] of Object.entries(files)) {
    const parts = path.split('/')
    const fileName = parts.pop()!
    let dir = dirHandle
    for (const part of parts) {
      dir = await dir.getDirectoryHandle(part, { create: true })
    }
    const fileHandle = await dir.getFileHandle(fileName, { create: true })
    const writable = await fileHandle.createWritable()
    await writable.write(data as ArrayBufferView<ArrayBuffer>)
    await closeWritableStream(writable)
  }

  const themeDir = await dirHandle.getDirectoryHandle(themeName)
  const metadataDir = await themeDir.getDirectoryHandle('META-INF')
  await removeOldFile(metadataDir, LEGACY_EDITOR_METADATA_FILENAME)

  // A previous export may have supplied these overrides for a different parent.
  // Leaving them behind prevents Keycloak from inheriting the new parent's templates.
  // Custom projects retain ownership of templates that the editor does not export.
  if (!params.replaceTemplateOverrides)
    return
  const loginDir = await themeDir.getDirectoryHandle('login')
  for (const filename of ['template.ftl', 'footer.ftl']) {
    if (`${themeName}/login/${filename}` in files)
      continue
    await removeOldFile(loginDir, filename)
  }
}

async function removeOldFile(dir: FileSystemDirectoryHandle, filename: string): Promise<void> {
  try {
    await dir.removeEntry(filename)
  }
  catch (error) {
    if (!(error instanceof DOMException && error.name === 'NotFoundError'))
      throw error
  }
}

async function closeWritableStream(writable: FileSystemWritableFileStream): Promise<void> {
  let didClose = false
  const closePromise = writable.close().then(() => {
    didClose = true
  })

  await Promise.race([
    closePromise,
    new Promise<void>(resolve => setTimeout(resolve, FILE_STREAM_CLOSE_TIMEOUT_MS)),
  ])

  if (!didClose) {
    console.warn('File stream close timed out; continuing to avoid stuck export UI.')
  }
}
