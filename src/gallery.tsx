import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { ThemeGallery } from './features/gallery/ThemeGallery'
import '@patternfly/react-core/dist/styles/base.css'
import './features/gallery/gallery.css'

createRoot(document.getElementById('gallery')!).render(
  <StrictMode><ThemeGallery /></StrictMode>,
)
