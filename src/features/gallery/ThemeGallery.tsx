import type { GalleryDownload, GalleryTheme } from './catalog'
import {
  Alert,
  Button,
  Card,
  CardBody,
  CardFooter,
  CardTitle,
  Content,
  ExpandableSection,
  Flex,
  FlexItem,
  Gallery,
  Masthead,
  MastheadBrand,
  MastheadContent,
  MastheadLogo,
  MastheadMain,
  Page,
  PageSection,
  SkipToContent,
  Title,
  Toolbar,
  ToolbarContent,
  ToolbarItem,
} from '@patternfly/react-core'
import { DownloadIcon } from '@patternfly/react-icons'
import { useState } from 'react'
import { galleryFilename, galleryThemes } from './catalog'

const downloadLabels: Record<GalleryDownload, string> = {
  jar: 'Download JAR',
  source: 'Source ZIP',
}

function ThemeCard({ theme }: { theme: GalleryTheme }) {
  const [busy, setBusy] = useState<GalleryDownload | null>(null)
  const [feedback, setFeedback] = useState('')
  const [failed, setFailed] = useState(false)
  const formats: GalleryDownload[] = ['jar', 'source']

  async function download(format: GalleryDownload) {
    setBusy(format)
    setFeedback('')
    setFailed(false)
    try {
      const { downloadGalleryTheme } = await import('./download')
      await downloadGalleryTheme(theme, format)
      setFeedback(`Download started: ${galleryFilename(theme.id, format)}`)
    }
    catch {
      setFailed(true)
    }
    finally {
      setBusy(null)
    }
  }

  return (
    <Card component="article" isFullHeight aria-labelledby={`title-${theme.id}`}>
      <a className="theme-gallery__preview" href={`./gallery/${theme.id}.webp`} aria-label={`Open ${theme.name} sign-in preview`}>
        <img src={`./gallery/${theme.id}.webp`} alt={`${theme.name} login screen, rendered in Keycloak`} width="1100" height="700" />
      </a>
      <CardTitle component="h2" id={`title-${theme.id}`}>{theme.name}</CardTitle>
      <CardBody>
        <Content component="p">{theme.description}</Content>
      </CardBody>
      <CardFooter>
        <Flex gap={{ default: 'gapSm' }}>
          {formats.map(format => (
            <FlexItem key={format}>
              <Button
                variant={format === 'jar' ? 'primary' : 'secondary'}
                icon={format === 'jar' ? <DownloadIcon /> : undefined}
                isDisabled={busy !== null}
                isLoading={busy === format}
                onClick={() => void download(format)}
              >
                {downloadLabels[format]}
              </Button>
            </FlexItem>
          ))}
        </Flex>
        <div className="theme-gallery__message" role="status">{feedback}</div>
        {failed && <Alert isInline variant="danger" title="Could not prepare the download. Please try again." />}
      </CardFooter>
    </Card>
  )
}

function GalleryMasthead() {
  return (
    <Masthead display={{ default: 'stack', sm: 'inline' }}>
      <MastheadMain>
        <MastheadBrand>
          <MastheadLogo href="./" className="theme-gallery__brand">
            <img src="./logo-light.svg" alt="" width="34" height="34" />
            <span>Keycloak Theme Editor</span>
          </MastheadLogo>
        </MastheadBrand>
      </MastheadMain>
      <MastheadContent>
        <Toolbar aria-label="Gallery navigation" className="theme-gallery__masthead-toolbar" inset={{ default: 'insetNone' }}>
          <ToolbarContent>
            <ToolbarItem align={{ default: 'alignEnd' }}>
              <Button component="a" href="https://github.com/kathari00/keycloak-theme-editor" variant="plain">GitHub</Button>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </MastheadContent>
    </Masthead>
  )
}

export function ThemeGallery() {
  return (
    <Page mainContainerId="theme-gallery-main" masthead={<GalleryMasthead />} skipToContent={<SkipToContent href="#theme-gallery-main">Skip to content</SkipToContent>}>
      <PageSection isWidthLimited>
        <Title headingLevel="h1" size="2xl">Theme gallery</Title>
        <Content component="p">Choose a base theme. Customize the layout and branding in Keycloak.</Content>
      </PageSection>
      <PageSection isWidthLimited variant="secondary" isFilled>
        <Gallery aria-label="Login themes" hasGutter minWidths={{ default: '16rem', md: '20rem', xl: '23rem' }}>
          {galleryThemes.map(theme => <ThemeCard key={theme.id} theme={theme} />)}
        </Gallery>
      </PageSection>

      <PageSection isWidthLimited>
        <ExpandableSection toggleText="Using these themes">
          <Content>
            <p>Install a JAR on your Keycloak server, then select it under Realm settings → Themes. Native Keycloak gallery themes require the v3 login theme.</p>
            <p>The downloads leave layout and branding at the theme defaults. In a Keycloak build with the integrated editor, open Theme settings to change them.</p>
            <p><a href="https://github.com/kathari00/keycloak-theme-editor/blob/feature/theme-gallery-workflow/docs/local-theme-workflow.md">Develop a theme locally</a></p>
            <p><a href="./editor.html">Classic editor for existing projects</a></p>
          </Content>
        </ExpandableSection>
      </PageSection>
    </Page>
  )
}
