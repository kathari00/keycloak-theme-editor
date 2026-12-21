export type GalleryFramework = 'keycloak' | 'carbon' | 'bootstrap'

export interface GalleryTheme {
  id: string
  name: string
  description: string
  framework: GalleryFramework
}

/** The gallery chooses a design system. Keycloak owns all branding and layout settings. */
export const galleryThemes: readonly GalleryTheme[] = [
  {
    id: 'keycloak-native',
    name: 'Keycloak',
    description: 'The native Keycloak v3 login theme.',
    framework: 'keycloak',
  },
  {
    id: 'ibm-carbon',
    name: 'IBM Carbon',
    description: 'IBM Carbon styling with locally bundled IBM Plex Sans.',
    framework: 'carbon',
  },
  {
    id: 'bootstrap',
    name: 'Bootstrap',
    description: 'Standard Bootstrap 5 styling for the Keycloak login.',
    framework: 'bootstrap',
  },
]

export type GalleryDownload = 'jar' | 'source'

export function galleryFilename(themeId: string, format: GalleryDownload): string {
  return `${themeId}${format === 'jar' ? '.jar' : '-source.zip'}`
}
