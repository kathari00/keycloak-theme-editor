import type { GalleryDownload, GalleryTheme } from './catalog'
import { useState } from 'react'
import { galleryFilename, galleryThemes } from './catalog'

const downloadLabels: Record<GalleryDownload, string> = {
  jar: 'Download JAR',
  preset: 'Preset JSON',
  source: 'Source ZIP',
}

function ThemeCard({ theme }: { theme: GalleryTheme }) {
  const [busy, setBusy] = useState<GalleryDownload | null>(null)
  const [feedback, setFeedback] = useState('')
  async function download(format: GalleryDownload) {
    setBusy(format)
    setFeedback('')
    try {
      const { downloadGalleryTheme } = await import('./download')
      downloadGalleryTheme(theme, format)
      setFeedback(`Download started: ${galleryFilename(theme.id, format)}`)
    }
    catch {
      setFeedback('Could not prepare this download. Please try again.')
    }
    finally {
      setBusy(null)
    }
  }

  return (
    <article className="theme-card" aria-labelledby={`title-${theme.id}`}>
      <a className="theme-card__preview" href={`./gallery/${theme.id}.webp`} aria-label={`Open ${theme.name} sign-in preview`}>
        <img src={`./gallery/${theme.id}.webp`} alt={`${theme.name} login screen, rendered in Keycloak`} width="1100" height="700" />
      </a>
      <div className="theme-card__body">
        <span className="tag">{theme.branding.layout}</span>
        <h3 id={`title-${theme.id}`}>{theme.name}</h3>
        <p>{theme.description}</p>
        <div className="theme-card__actions">
          {(Object.keys(downloadLabels) as GalleryDownload[]).map(format => (
            <button type="button" className={format === 'jar' ? 'primary' : undefined} disabled={busy !== null} key={format} onClick={() => void download(format)}>
              {busy === format ? 'Preparing…' : downloadLabels[format]}
            </button>
          ))}
        </div>
        <div className="theme-card__status" role="status">{feedback}</div>
      </div>
    </article>
  )
}

export function ThemeGallery() {
  return (
    <>
      <a className="skip" href="#themes">Skip to themes</a>
      <header className="site-bar">
        <a href="./" className="site-mark">
          <span aria-hidden="true">◈</span>
          {' '}
          Keycloak Theme Editor
        </a>
        <nav aria-label="Main navigation">
          <a href="#workflow">Use a theme</a>
          <a href="./editor.html">Classic editor ↗</a>
        </nav>
      </header>
      <main>
        <section className="hero">
          <p className="eyebrow">
            <span aria-hidden="true" />
            {' '}
            CURATED COLLECTION
          </p>
          <h1>
            Make sign-in
            <br />
            feel like yours.
          </h1>
          <p>Pick a look for your Keycloak login. Install it as a theme, apply just the branding, or take the source and make it your own.</p>
          <a href="#themes" className="hero-link">Explore themes ↓</a>
        </section>

        <section id="themes" className="collection" aria-labelledby="gallery-title">
          <div className="collection-heading">
            <h2 id="gallery-title">Login themes</h2>
            <p>
              {galleryThemes.length}
              {' '}
              themes · Requires the Keycloak v3 login theme
            </p>
          </div>
          <div className="theme-grid">
            {galleryThemes.map(theme => <ThemeCard key={theme.id} theme={theme} />)}
          </div>
        </section>

        <section id="workflow" className="workflow" aria-labelledby="workflow-title">
          <p className="eyebrow">YOUR NEXT STEP</p>
          <h2 id="workflow-title">Three ways to use a theme</h2>
          <div className="workflow-grid">
            <article>
              <h3>01 · Install the JAR</h3>
              <p>
                Deploy the archive to your Keycloak server, then select it under
                {' '}
                <strong>Realm settings → Themes</strong>
                .
              </p>
            </article>
            <article>
              <h3>02 · Apply a preset</h3>
              <p>Import the JSON in a Theme settings panel that supports branding presets. Review the preview and save explicitly.</p>
            </article>
            <article>
              <h3>03 · Edit the source</h3>
              <p>Unzip into a local project, edit FreeMarker or CSS in your IDE, then preview in a development Keycloak server.</p>
              <a href="https://github.com/kathari00/keycloak-theme-editor/blob/feature/theme-gallery-workflow/docs/local-theme-workflow.md">Read the local workflow ↗</a>
            </article>
          </div>
        </section>
      </main>
      <footer>
        <span>Keycloak Theme Editor</span>
        <a href="https://github.com/kathari00/keycloak-theme-editor">Source on GitHub ↗</a>
      </footer>
    </>
  )
}
