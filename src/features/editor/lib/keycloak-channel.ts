/**
 * The `latest` build (latest.keycloak-theme-editor.org) shows Keycloak's main branch
 * as it is: only its own themes, without the editor's presets and frameworks.
 */
export const IS_KEYCLOAK_LATEST = import.meta.env.VITE_KEYCLOAK_CHANNEL === 'latest'
