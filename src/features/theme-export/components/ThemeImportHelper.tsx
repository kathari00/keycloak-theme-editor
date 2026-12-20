import { Alert, Button, FileUpload, Form, FormGroup, HelperText, HelperTextItem } from '@patternfly/react-core'
import { useState } from 'react'
import { parseThemeProject } from '../../theme-project/project'
import { THEME_PROJECT_IMPORTED_EVENT } from '../../theme-project/project-state'
import { importJarFile, THEME_JAR_IMPORTED_EVENT } from '../jar-import-service'

interface ImportStatus {
  tone: 'idle' | 'loading' | 'success' | 'error'
  message: string
}

function ImportStatusAlert({ status }: { status: ImportStatus }) {
  if (!status.message) {
    return null
  }

  const statusVariant = status.tone === 'error'
    ? 'danger'
    : status.tone === 'success'
      ? 'success'
      : 'info'
  const statusTitle = status.tone === 'error'
    ? 'Import failed'
    : status.tone === 'success'
      ? 'Theme imported'
      : 'Importing theme'

  return (
    <Alert isInline variant={statusVariant} title={statusTitle}>
      {status.message}
    </Alert>
  )
}

export default function ThemeImportHelper() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [filename, setFilename] = useState('')
  const [status, setStatus] = useState<ImportStatus>({ tone: 'idle', message: '' })
  const [isImporting, setIsImporting] = useState(false)

  const handleFileInputChange = (_event: unknown, file: File) => {
    setSelectedFile(file)
    setFilename(file.name)
    setStatus({ tone: 'idle', message: '' })
  }

  const handleClear = () => {
    setSelectedFile(null)
    setFilename('')
    setStatus({ tone: 'idle', message: '' })
  }

  const handleImport = async () => {
    if (!selectedFile || isImporting)
      return

    setStatus({ tone: 'loading', message: 'Importing theme...' })
    setIsImporting(true)
    try {
      if (selectedFile.name.toLowerCase().endsWith('.json')) {
        const project = parseThemeProject(await selectedFile.text())
        window.dispatchEvent(new CustomEvent(THEME_PROJECT_IMPORTED_EVENT, { detail: project }))
        setStatus({ tone: 'success', message: 'Theme project imported' })
        return
      }
      const result = await importJarFile(selectedFile)
      if (typeof window !== 'undefined' && window.dispatchEvent) {
        window.dispatchEvent(new CustomEvent(THEME_JAR_IMPORTED_EVENT, { detail: result }))
      }
      const label = result.themeName ? `Imported theme: ${result.themeName}` : 'Theme imported'
      setStatus({ tone: 'success', message: label })
    }
    catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'Error importing theme file. Please check the file and try again.'
      setStatus({ tone: 'error', message })
    }
    finally {
      setIsImporting(false)
    }
  }

  return (
    <Form>
      <FormGroup label="Select theme file" fieldId="jar-file-input">
        <FileUpload
          id="jar-file-input"
          filename={filename}
          filenamePlaceholder="Drag and drop a .jar or project .json file"
          browseButtonText="Browse"
          clearButtonText="Clear"
          onFileInputChange={handleFileInputChange}
          onClearClick={handleClear}
          dropzoneProps={{ accept: { 'application/java-archive': ['.jar'], 'application/json': ['.json'] }, maxSize: undefined }}
        />
        <HelperText>
          <HelperTextItem>Upload a Keycloak theme JAR or a theme project JSON with shared defaults and per-type overrides.</HelperTextItem>
        </HelperText>
      </FormGroup>

      <ImportStatusAlert status={status} />

      <Button
        variant="primary"
        onClick={handleImport}
        isDisabled={isImporting || !selectedFile}
      >
        {isImporting ? 'Importing...' : filename.toLowerCase().endsWith('.json') ? 'Import Project JSON' : 'Import JAR Theme'}
      </Button>
    </Form>
  )
}
