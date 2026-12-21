import { describe, expect, it } from 'vitest'
import { contextFromKeycloakSettings, defineConfig } from '../../bin/kc-mocks.src'
import { resolveContextMocks } from '../generate-preview'

describe('preview context from saved Keycloak settings', () => {
  it('prefills the existing local context with display fields and explicit false values', () => {
    const realm = {
      realm: 'demo',
      displayName: 'North & South <Demo>',
      rememberMe: false,
      registrationAllowed: true,
      resetPasswordAllowed: false,
      sslRequired: 'all',
      smtpServer: { password: 'not-for-a-preview' },
      displayNameHtml: '<style>do not carry across</style>',
      attributes: { private: 'discarded' },
    }
    const client = {
      clientId: 'shop',
      name: 'Shop',
      description: 'Public storefront',
      secret: 'not-for-a-preview',
      attributes: { login_theme: 'shop-theme', unrelated: 'discarded' },
      redirectUris: ['https://private.example/callback'],
    }
    const context = contextFromKeycloakSettings(realm, client)
    expect(context).toEqual({
      realm: {
        name: 'demo',
        displayName: 'North & South <Demo>',
        displayNameHtml: 'North &amp; South &lt;Demo&gt;',
        rememberMe: false,
        registrationAllowed: true,
        resetPasswordAllowed: false,
      },
      client: { clientId: 'shop', name: 'Shop', description: 'Public storefront' },
      title: 'Sign in to North & South <Demo>',
    })
    const config = defineConfig({ pages: { 'login.ftl': context } })
    expect(config.pages?.['login.ftl']).toBe(context)
    const resolved = resolveContextMocks({ pages: { 'login.ftl': context }, states: {} })
    expect(resolved.pages['login.ftl']).toMatchObject({
      realm: context.realm,
      client: context.client,
      url: expect.objectContaining({ loginAction: expect.any(String) }),
    })
    expect(JSON.stringify(resolved.pages['login.ftl'])).not.toContain('not-for-a-preview')
    expect(JSON.stringify(resolved.pages['login.ftl'])).not.toContain('private.example')
  })

  it('uses the realm name if display name is not configured and does not invent flags', () => {
    expect(contextFromKeycloakSettings({ realm: 'demo', displayName: '  ' })).toEqual({
      title: 'Sign in to demo',
      realm: { name: 'demo', displayName: 'demo', displayNameHtml: 'demo' },
    })
  })
})
