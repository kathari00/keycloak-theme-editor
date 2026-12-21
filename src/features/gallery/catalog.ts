import type { Branding } from '../editor/components/shared-branding/preset'
import type { LayoutId } from '../editor/lib/layouts/types'
import type { QuickSettings } from '../editor/stores/types'

type GalleryBranding = Branding & {
  layout: LayoutId
  primaryColor: string
  secondaryColor: string
  backgroundColor: string
  cardRadius: QuickSettings['colorPresetBorderRadius']
  cardShadow: QuickSettings['colorPresetCardShadow']
}

export type GalleryFramework = 'keycloak' | 'carbon' | 'bootstrap'

export const galleryFrameworkNames: Record<GalleryFramework, string> = {
  keycloak: 'Keycloak',
  carbon: 'IBM Carbon',
  bootstrap: 'Bootstrap',
}

export interface GalleryTheme {
  id: string
  name: string
  description: string
  framework?: 'carbon' | 'bootstrap'
  bootstrapVariant?: 'flatly'
  branding: GalleryBranding
}

/** The reviewable catalog is the source for both downloads and gallery illustrations. */
export const galleryThemes: readonly GalleryTheme[] = [
  {
    id: 'carbon-split',
    name: 'Carbon Split',
    description: 'IBM Carbon styling, a split layout and locally bundled IBM Plex Sans.',
    framework: 'carbon',
    branding: {
      layout: 'split',
      primaryColor: '#0F62FE',
      secondaryColor: '#393939',
      backgroundColor: '#F4F4F4',
      cardRadius: 'sharp',
      cardShadow: 'none',
    },
  },
  {
    id: 'bootstrap-flatly',
    name: 'Bootstrap Flatly',
    description: 'The Bootswatch Flatly skin on Bootstrap 5, with a horizontal login layout.',
    framework: 'bootstrap',
    bootstrapVariant: 'flatly',
    branding: {
      layout: 'horizontal',
      primaryColor: '#2C3E50',
      secondaryColor: '#18BC9C',
      backgroundColor: '#ECF0F1',
      cardRadius: 'rounded',
      cardShadow: 'subtle',
    },
  },
  {
    id: 'juniper',
    name: 'Juniper',
    description: 'A centered sign-in card with soft edges and a quiet green palette.',
    branding: {
      layout: 'card',
      primaryColor: '#245B4D',
      secondaryColor: '#6C8F6B',
      backgroundColor: '#DDE9DE',
      cardRadius: 'pill',
      cardShadow: 'subtle',
      fontFamily: 'system-ui',
      headingFontFamily: 'serif',
    },
  },
  {
    id: 'terracotta',
    name: 'Terracotta',
    description: 'A wide card with a warm accent and the brand beside the form.',
    branding: {
      layout: 'horizontal',
      primaryColor: '#9B4532',
      secondaryColor: '#AB6851',
      backgroundColor: '#F3E2D6',
      cardRadius: 'rounded',
      cardShadow: 'subtle',
      fontFamily: 'system-ui',
      headingFontFamily: 'serif',
    },
  },
  {
    id: 'midnight',
    name: 'Midnight',
    description: 'A navy brand panel and bright blue actions in a high-contrast split layout.',
    branding: {
      layout: 'split',
      primaryColor: '#2A50AF',
      secondaryColor: '#596AA5',
      backgroundColor: '#D8E0F2',
      cardRadius: 'rounded',
      cardShadow: 'strong',
      fontFamily: 'system-ui',
      headingFontFamily: 'system-ui',
    },
  },
]

export type GalleryDownload = 'jar' | 'preset' | 'source'

export function galleryFilename(themeId: string, format: GalleryDownload): string {
  return `${themeId}${format === 'jar' ? '.jar' : format === 'preset' ? '-preset.json' : '-source.zip'}`
}
