# Seed a local preview with saved Keycloak settings

The standalone CLI still renders FreeMarker with its existing context and
synthetic page states. To seed the display fields from saved Admin API
representations, import the helper in your local `kc-page.ts`:

```ts
import { contextFromKeycloakSettings, defineConfig } from 'keycloak-theme-editor'

const realm = {
  realm: 'northwind',
  displayName: 'Northwind',
  registrationAllowed: false,
  resetPasswordAllowed: true,
  rememberMe: false,
}
const client = { clientId: 'shop', name: 'Northwind Shop' }
const context = contextFromKeycloakSettings(realm, client)

export default defineConfig({
  pages: {
    'login.ftl': context,
    'login-reset-password.ftl': context,
  },
})
```

This works with copies of the saved realm/client settings too. The helper
copies only the display name, a small set of login UI flags, and client
identification text. It does not pick or download a theme; use the matching
templates in your local editor project. It does not copy secrets, redirect
URLs, custom attributes, or user data. Keep local environment inputs out
of version control. Page-specific simulated states remain available and can
intentionally override context defaults while testing.

In a running Keycloak server, use its login preview for the effective
installed client or realm theme. A local fixture does not run the realm's
authentication flow or contact its identity providers.
