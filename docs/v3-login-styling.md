# Keycloak v3 login styling

The editor discovers custom properties from the active theme's CSS declarations and `var()` references.
Add an overridable property to the stylesheet that consumes it rather than maintaining a per-theme list of properties.

v3 and Custom share `--keycloak-bg-logo-url` for the background image.
Omit the property for the theme's own default, set it to a CSS image for a custom background, or set it to `none` to remove it.
The background color is independent.
When a preset stylesheet references a bundled image, v3 export copies the image at its original relative path so Keycloak can serve it from the exported theme.

The base login template provides stable `data-kc-part` selectors for the layout, container, card, card header, and card body.
These hooks do not select a layout or add components.
The editor's Card, Horizontal, and Split layouts remain stylesheets.
Older themes can continue to use their existing classes.

## Reopening exports

New exports do not write `META-INF/keycloak-theme-editor.json`.
The editor restores project details from the optional, versioned project descriptor.
For older exports the editor can also use the stylesheet declarations, the
generated layout block, and its earlier `theme.properties` comments or JSON.
`META-INF/keycloak-themes.json` remains the runtime registration manifest.

## Theme project JSON (version 1)

Use **Download project JSON** in the export dialog to edit the project settings
and **Import Project JSON** to apply them without replacing the current styles.
A JAR or a folder ZIP also contains this single optional project descriptor at
`META-INF/keycloak-theme-project.json`. Keycloak still reads its usual
`META-INF/keycloak-themes.json` manifest and the generated runtime files.

```json
{
  "version": 1,
  "defaults": { "primaryColor": "#1955aa", "backgroundImage": null },
  "overrides": {
    "login": { "layout": "split", "cardRadius": 6, "backgroundColor": "#f0f3f8" },
    "account": { "parent": "keycloak.v4" },
    "admin": { "parent": "keycloak.v3", "primaryColor": "#a51244" },
    "email": { "parent": "keycloak" }
  }
}
```

Omitted values inherit from `defaults`; `null` explicitly clears an optional
image. Name an existing packaged image such as `img/logo.svg` under the theme
type's resources or `common/resources` for a shared asset. Import the JAR first
if the JSON references archived assets, then import the edited JSON.
A new non-login type needs a parent available in the target Keycloak version;
existing types and their files are retained when a JAR is re-exported.

The login editor shows the resolved branding. Login-only settings include
`layout` and `cardRadius` (pixels). Web theme types get a generated
CSS file; account/admin also get the console logo property. Email writes
`kte_*` entries in `theme.properties` for templates to consume explicitly.
This is not a new account/admin/email visual editor or a drop-in replacement
for the upstream Quick Theme `theme-settings.json` format.
