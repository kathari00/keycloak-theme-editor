# Develop a theme with Keycloak

Start with the Source ZIP from the gallery or an existing theme directory. The folder name is the installed theme name. Keep FreeMarker, CSS, messages, and assets here in version control:

```text
acme-login/
  login/
    theme.properties
    template.ftl
    messages/messages_en.properties
    resources/css/acme.css
```

Keep your original parent, import, and styles declarations in theme.properties. Inherit default templates and override only what is needed. Match the Keycloak version in development and deployment.

## Start a released Keycloak with Erik’s runner

Install Java for the exact official Keycloak release you target. The pinned runner symlinks the working directory into its downloaded Keycloak installation, so you keep editing your existing source:

```sh
npx --yes keycloak-runner@0.0.1-alpha.3 \
  --version "$KEYCLOAK_VERSION" \
  --theme acme-login:./acme-login \
  -- --http-host=127.0.0.1
```

Set KEYCLOAK_VERSION to the release tag. Use a disposable realm and test credentials, select acme-login under **Realm settings → Themes**, and verify the actual login. The official release does not include the review fork’s integrated preview.

## Try the integrated preview on the review fork

This runner version downloads from keycloak/keycloak and does not accept a local or fork distribution. Use a built distribution from the [review branch](https://github.com/kathari00/keycloak/tree/feature/theme-dev-preview) instead:

```sh
ln -s "$(pwd)/acme-login" "$KEYCLOAK_HOME/themes/acme-login"
"$KEYCLOAK_HOME/bin/kc.sh" start-dev --http-host=127.0.0.1
```

The target theme name in themes/ must not already exist. On Windows, use a junction or edit the installed copy, then use bin/kc.bat. Select the theme on the test realm, choose a scenario in **Realm settings → Themes**, and select **Reload preview** after editing a template in your IDE.

**Save theme** applies branding to the realm, not to the files. Use the preset JSON to transfer those branding settings to another compatible editor. If a change should travel in the deployed theme independently of realm settings, keep its CSS in the source directory. Verify the actual login too: preview scenarios do not run authentication flows.

## Pack the same files

From a checkout of this repository:

```sh
npm ci
npm run pack:theme -- ./acme-login ./artifacts/acme-login.jar
```

The CLI built from this branch also exposes the same command as `keycloak-theme-editor pack <theme-folder> <output.jar>`. It is not in the published npm version yet.

The packer registers the theme in META-INF/keycloak-themes.json and copies theme files to theme/acme-login/ without processing FreeMarker or CSS. It does not need Keycloak, Java or a server, and refuses to replace an existing JAR. Put the JAR in the providers/ directory of a fresh matching Keycloak distribution, start it, select the Login theme on a test realm, and open a real sign-in. Do not install an exploded theme with the same name beside the JAR, as it may mask packaging problems.

The classic web/local editor remains available for existing mock-based projects. Keycloak does not need the gallery or an internet connection to render a locally installed theme.

## Gallery compatibility

- **Keycloak** themes inherit the **Keycloak v3 login theme**. The gallery packages the same branding values as CSS and also offers the portable preset separately. Verify the pinned v3 stylesheet and token projection with `node tools/sync-shared-branding.mjs --check`.
- **IBM Carbon** and **Bootstrap Flatly** inherit Keycloak's base FreeMarker theme, with the editor's existing framework bindings. The gallery snapshots the base class mappings so both builds of the site use the same export inputs. These downloads carry framework CSS in both the JAR and source ZIP. Carbon bundles IBM Plex Sans; Flatly uses local system fonts rather than its optional remote font. A branding preset does not install a framework, so these cards offer only JAR and source.

The preview images are captures of the actual packaged login themes, not the gallery chrome. A different Keycloak version, theme parent, or overriding realm branding can change the result.
