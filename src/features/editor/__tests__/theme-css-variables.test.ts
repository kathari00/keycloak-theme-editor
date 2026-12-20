import { describe, expect, it } from 'vitest'
import { discoverThemeCssVariables } from '../lib/quickstart-variable-registry'

describe('theme CSS variable discovery', () => {
  it('finds declarations and nested fallbacks without a separate catalog', () => {
    const css = `
      /* --quickstart-not-a-token: false; */
      :root { --keycloak-logo-url: var(--quickstart-logo-url, url(a.svg)); }
      @media (prefers-color-scheme: dark) {
        .login { color: var(--quickstart-text-primary-dark, var(--pf-t--global--text--color--regular)); }
      }
      .login { width: var(--keycloak-login-card-width, 34rem); background: var(--keycloak-logo-url); }
    `
    expect(discoverThemeCssVariables(css).map(token => token.name)).toEqual([
      '--keycloak-logo-url',
      '--quickstart-logo-url',
      '--quickstart-text-primary-dark',
      '--keycloak-login-card-width',
    ])
  })
})
