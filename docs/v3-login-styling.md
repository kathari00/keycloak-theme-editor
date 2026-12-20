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
The editor recognizes the framework from the declared stylesheets and the layout from its generated CSS block.
Comments in `theme.properties` retain the source preset and a non-default Bootstrap variant when needed; Keycloak ignores those comments.
The older editor JSON is still accepted on import.
`META-INF/keycloak-themes.json` remains the runtime registration manifest.
