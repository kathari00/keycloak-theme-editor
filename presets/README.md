# Curated login presets

The checked-in catalog is the source of truth. A maintainer can review the palette as data, then regenerate all downloads with:

```sh
node tools/generate-preset-catalog.mjs
node tools/generate-preset-catalog.mjs --check
node --test tools/__tests__/preset-catalog.test.mjs
```

A Vite deployment serves the gallery at `/presets/index.html`. The current entries are examples to review before deploying. Remove an entry's old downloads when retiring a preset.

Each link offers two formats from the same source:

- The versioned JSON contains the overrides that Quick Theme can import. Keycloak saves the values in the chosen realm or client; it need not reach the website during login.
- The CSS is an optional download for people deploying or editing a theme that consumes the shared login tokens. It is not uploaded or executed by Quick Theme.

Version 1 intentionally contains only the shared primary color. It does not replace the installed theme or include selectors, templates, external resources, or images in the imported preset.
