import type { GalleryDownload, GalleryFramework, GalleryTheme } from './catalog'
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
  FormSelect,
  FormSelectOption,
  Gallery,
  Label,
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
import { galleryFilename, galleryFrameworkNames, galleryThemes } from './catalog'

const downloadLabels: Record<GalleryDownload, string> = {
  jar: 'Download JAR',
  source: 'Source ZIP',
  preset: 'Preset JSON',
}

const frameworkColors = {
  keycloak: 'grey',
  carbon: 'blue',
  bootstrap: 'purple',
} as const

const frameworkOptions = ['all', 'keycloak', 'carbon', 'bootstrap'] as const
const layoutNames = { card: 'Card', horizontal: 'Horizontal', split: 'Split' } as const

function ThemeCard({ theme }: { theme: GalleryTheme }) {
  const [busy, setBusy] = useState<GalleryDownload | null>(null)
  const [feedback, setFeedback] = useState('')
  const [failed, setFailed] = useState(false)
  const framework = theme.framework ?? 'keycloak'
  const formats: GalleryDownload[] = theme.framework ? ['jar', 'source'] : ['jar', 'source', 'preset']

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
        <Flex gap={{ default: 'gapSm' }} className="theme-gallery__labels">
          <FlexItem><Label color={frameworkColors[framework]} isCompact>{galleryFrameworkNames[framework]}</Label></FlexItem>
          <FlexItem><Label isCompact variant="outline">{layoutNames[theme.branding.layout]}</Label></FlexItem>
        </Flex>
        <Content component="p">{theme.description}</Content>
      </CardBody>
      <CardFooter>
        <Flex gap={{ default: 'gapSm' }}>
          {formats.map(format => (
            <FlexItem key={format}>
              <Button
                variant={format === 'jar' ? 'primary' : format === 'preset' ? 'link' : 'secondary'}
                isInline={format === 'preset'}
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
              <Button component="a" href="./editor.html" variant="plain">Classic editor</Button>
            </ToolbarItem>
            <ToolbarItem>
              <Button component="a" href="https://github.com/kathari00/keycloak-theme-editor" variant="plain">GitHub</Button>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
      </MastheadContent>
    </Masthead>
  )
}

export function ThemeGallery() {
  const [framework, setFramework] = useState<GalleryFramework | 'all'>('all')
  const visibleThemes = galleryThemes.filter(theme => framework === 'all' || (theme.framework ?? 'keycloak') === framework)

  return (
    <Page mainContainerId="theme-gallery-main" masthead={<GalleryMasthead />} skipToContent={<SkipToContent href="#theme-gallery-main">Skip to content</SkipToContent>}>
      <PageSection isWidthLimited>
        <Title headingLevel="h1" size="2xl">Theme gallery</Title>
        <Content component="p">Preview and download login themes for Keycloak.</Content>
      </PageSection>
      <PageSection isWidthLimited variant="secondary" isFilled>
        <Toolbar aria-label="Theme filters" className="theme-gallery__filter-toolbar" inset={{ default: 'insetNone' }}>
          <ToolbarContent>
            <ToolbarItem>
              <FormSelect
                aria-label="Filter by framework"
                value={framework}
                onChange={(_, value) => {
                  const selected = frameworkOptions.find(option => option === value)
                  if (selected)
                    setFramework(selected)
                }}
              >
                {frameworkOptions.map(option => (
                  <FormSelectOption
                    key={option}
                    value={option}
                    label={option === 'all' ? 'All frameworks' : galleryFrameworkNames[option]}
                  />
                ))}
              </FormSelect>
            </ToolbarItem>
            <ToolbarItem align={{ default: 'alignEnd' }}>
              <Content component="small" role="status">{visibleThemes.length === 1 ? '1 theme' : `${visibleThemes.length} themes`}</Content>
            </ToolbarItem>
          </ToolbarContent>
        </Toolbar>
        <Gallery aria-label="Login themes" hasGutter minWidths={{ default: '16rem', md: '20rem', xl: '23rem' }}>
          {visibleThemes.map(theme => <ThemeCard key={theme.id} theme={theme} />)}
        </Gallery>
      </PageSection>

      <PageSection isWidthLimited>
        <ExpandableSection toggleText="Using these themes">
          <Content>
            <p>Install a JAR on your Keycloak server, then select it under Realm settings → Themes. Native Keycloak gallery themes require the v3 login theme.</p>
            <p>Carbon and Bootstrap ship their own CSS in the JAR or source ZIP. A branding preset does not install a framework.</p>
            <p><a href="https://github.com/kathari00/keycloak-theme-editor/blob/feature/theme-gallery-workflow/docs/local-theme-workflow.md">Develop a theme locally</a></p>
          </Content>
        </ExpandableSection>
      </PageSection>
    </Page>
  )
}
