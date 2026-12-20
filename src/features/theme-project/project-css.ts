import type { ProjectThemeType, ThemeAppearance } from './project'

export function projectCssFor(type: Exclude<ProjectThemeType, 'email'>, values: ThemeAppearance, options: {
  imageUrl?: (path: string) => string
  cardRadius?: number
} = {}): string {
  const { imageUrl = path => `../${path}`, cardRadius } = options
  const primary = values.primaryColor
  const secondary = values.secondaryColor
  const background = values.backgroundColor
  const image = (path: string | null | undefined) => path === undefined ? undefined : path === null ? 'none' : `url("${imageUrl(path)}")`
  const vars = {
    '--quickstart-primary-color': primary,
    '--quickstart-primary-color-light': primary,
    '--quickstart-primary-color-dark': primary,
    '--quickstart-secondary-color': secondary,
    '--quickstart-secondary-color-light': secondary,
    '--quickstart-secondary-color-dark': secondary,
    '--quickstart-bg-color': background,
    '--quickstart-bg-color-light': background,
    '--quickstart-bg-color-dark': background,
    '--keycloak-bg-logo-url': image(values.backgroundImage),
    '--quickstart-bg-image': image(values.backgroundImage),
    '--keycloak-logo-url': image(values.logo),
    '--quickstart-logo-url': image(values.logo),
    '--quickstart-border-radius': type === 'login' && cardRadius !== undefined ? `${cardRadius}px` : undefined,
    ...(type === 'login'
      ? {}
      : {
          '--pf-t--global--color--brand--default': primary,
          '--pf-v5-global--primary-color--100': primary,
        }),
  }
  const lines = Object.entries(vars).flatMap(([name, value]) => value === undefined ? [] : [`  ${name}: ${value};`])
  if (!lines.length)
    return ''
  const root = `:root, :root.pf-v6-theme-dark, :root.pf-v5-theme-dark, :root.kcDarkModeClass {\n${lines.join('\n')}\n}\n`
  const canvas = type === 'login'
    ? ''
    : [
        background ? '  background-color: var(--quickstart-bg-color);' : '',
        values.backgroundImage !== undefined ? '  background-image: var(--keycloak-bg-logo-url);' : '',
      ].filter(Boolean).join('\n')
  const hideConsoleLogo = values.logo === null && (type === 'admin' || type === 'account')
    ? ':is(.pf-v6-c-masthead, .pf-v5-c-masthead) :is(.pf-v6-c-brand, .pf-v5-c-brand) { display: none; }\n'
    : ''
  return root + (canvas ? `body {\n${canvas}\n}\n` : '') + hideConsoleLogo
}
