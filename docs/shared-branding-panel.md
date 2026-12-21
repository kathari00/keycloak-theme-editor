# Shared Quick Start branding

The Keycloak fork owns the shared React panel and preset codec. The standalone
editor pins the three identical files from a specific commit. Verify the copy
with `node tools/sync-shared-branding.mjs --check`.

## Portable preset

Version 2 is a portable styling document, not a full editor project:

```json
{
  "version": 2,
  "branding": {
    "layout": "split",
    "primaryColor": "#315b82",
    "secondaryColor": "#aabbcc",
    "backgroundColor": "#dceeff",
    "cardRadius": "pill",
    "cardShadow": "strong",
    "fontFamily": "monospace",
    "headingFontFamily": "serif"
  }
}
```

All fields are optional. Absent values keep the corresponding theme default.
A v2 import replaces the portable settings; a v1 import only changes the primary
color, and its explicit `null` clears the primary override. Unknown fields or
values are rejected rather than silently dropped. The exported colors come from
the active mode in the standalone editor; applying a portable palette sets the
same colors in light and dark. Full project and JAR formats, custom fonts, images
and templates are unaffected by this format.

Both hosts share preset parsing and the branding controls. Quick Theme uses the
active realm theme and renders three FreeMarker scenarios (sign-in, invalid
credentials, password reset). Appearance-only changes update CSS custom
properties in the existing preview, without another server render. The
standalone editor retains its full page set and richer local asset controls.
The realm layouts are responsive; custom themes that do not use the v3 layout
hooks keep their own layout.
