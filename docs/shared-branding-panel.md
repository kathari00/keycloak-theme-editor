# Shared branding panel prototype

The Quick Theme branch in the Keycloak fork owns the React panel, its CSS and the
versioned preset parser. This editor vendors exactly those three files from a
pinned Git commit. Edit the source in the fork and update the pin and checksums
rather than fixing the copy independently. Check the vendored files offline
with `node tools/sync-shared-branding.mjs --check`.

The Keycloak host supplies the saved realm preference and persists changes
through its existing branding flow. The standalone host connects the same
panel to the v3 Quick Start project's local CSS token state. The panel does not
know whether it is running in Keycloak or standalone.

The small v1 interchange document is `{"version":1,"primaryColor":"#315b82"}`.
`null` means clear the local override, not copy the default color. Other project
fields are unchanged by import. Unrecognized formats are rejected instead of
silently losing data on export. Full project and JAR formats are unchanged.
