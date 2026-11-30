/**
 * The `latest` build (latest.keycloak-theme-editor.org) shows Keycloak's main branch
 * as it is: only its own themes, without the editor's presets and frameworks.
 */
// Vite fills in import.meta.env; the Node tooling that imports this file (tools/, bin/) has neither the types nor the object.
const env = (import.meta as { env?: Record<string, string | undefined> }).env
export const IS_KEYCLOAK_LATEST = env?.VITE_KEYCLOAK_CHANNEL === 'latest'
