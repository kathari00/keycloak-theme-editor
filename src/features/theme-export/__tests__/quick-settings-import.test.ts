import { describe, expect, it } from 'vitest'
import { parseQuickSettingsFromImportedTheme } from '../quick-settings-import'

describe('quick-settings-import parser', () => {
  it('retains the native v3 defaults and reads dark-mode overrides separately', () => {
    const parsed = parseQuickSettingsFromImportedTheme({
      quickStartCss: ':root { --quickstart-primary-color: #123456; } :root.pf-v6-theme-dark { --quickstart-primary-color: #abcdef; }',
      stylesCss: '',
      preferThemeDefaults: true,
    })
    expect(parsed?.light).toMatchObject({
      colorPresetPrimaryColor: '#123456',
      colorPresetSecondaryColor: '',
      colorPresetBorderRadius: 'theme',
      colorPresetCardShadow: 'theme',
    })
    expect(parsed?.dark?.colorPresetPrimaryColor).toBe('#abcdef')
  })

  it('collects quickstart variables from @layer and @container blocks', () => {
    const parsed = parseQuickSettingsFromImportedTheme({
      quickStartCss: '',
      stylesCss: `@layer defaults {
  :root {
    --quickstart-secondary-color-light: #dddddd;
    --quickstart-secondary-color-dark: #dddddd;
    --quickstart-secondary-color: var(--quickstart-secondary-color-light);
  }

  @container (min-width: 30rem) {
    html:not(.pf-v5-theme-dark) {
      --quickstart-primary-color-light: #112233;
      --quickstart-primary-color: var(--quickstart-primary-color-light);
    }

    html.pf-v5-theme-dark {
      --quickstart-primary-color-dark: #445566;
      --quickstart-primary-color: var(--quickstart-primary-color-dark);
    }
  }
}`,
      customCss: '',
      messagesPropertiesText: '',
    })

    expect(parsed?.light?.colorPresetPrimaryColor).toBe('#112233')
    expect(parsed?.dark?.colorPresetPrimaryColor).toBe('#445566')
    expect(parsed?.light?.colorPresetSecondaryColor).toBe('#dddddd')
    expect(parsed?.dark?.colorPresetSecondaryColor).toBe('#dddddd')
  })

  it('ignores commented quickstart variables', () => {
    const parsed = parseQuickSettingsFromImportedTheme({
      quickStartCss: '',
      stylesCss: `:root {
  /* --quickstart-primary-color-light: #ff0000; */
  --quickstart-secondary-color-light: #00ff00;
  --quickstart-secondary-color-dark: #00ff00;
  --quickstart-secondary-color: var(--quickstart-secondary-color-light);
}`,
      customCss: '',
      messagesPropertiesText: '',
    })

    expect(parsed?.light?.colorPresetPrimaryColor).toBe('#0066cc')
    expect(parsed?.dark?.colorPresetPrimaryColor).toBe('#0066cc')
    expect(parsed?.light?.colorPresetSecondaryColor).toBe('#00ff00')
  })

  it('reads paired light and dark quickstart color variables by mode', () => {
    const parsed = parseQuickSettingsFromImportedTheme({
      quickStartCss: `:root {
  --quickstart-primary-color-light: #123456;
  --quickstart-primary-color-dark: #abcdef;
  --quickstart-primary-color: var(--quickstart-primary-color-light);
  --quickstart-secondary-color-light: #111111;
  --quickstart-secondary-color-dark: #222222;
  --quickstart-secondary-color: var(--quickstart-secondary-color-light);
  --quickstart-bg-color-light: #f0f4f9;
  --quickstart-bg-color-dark: #1e1f20;
  --quickstart-bg-color: var(--quickstart-bg-color-light);
}`,
      stylesCss: '',
      customCss: '',
      messagesPropertiesText: '',
    })

    expect(parsed?.light?.colorPresetPrimaryColor).toBe('#123456')
    expect(parsed?.dark?.colorPresetPrimaryColor).toBe('#abcdef')
    expect(parsed?.light?.colorPresetSecondaryColor).toBe('#111111')
    expect(parsed?.dark?.colorPresetSecondaryColor).toBe('#222222')
    expect(parsed?.light?.colorPresetBgColor).toBe('#f0f4f9')
    expect(parsed?.dark?.colorPresetBgColor).toBe('#1e1f20')
  })

  it('reads mode-scoped quickstart variables emitted by export', () => {
    const parsed = parseQuickSettingsFromImportedTheme({
      quickStartCss: `:root,
html:not(.kcDarkModeClass) body:not(.kcDarkModeClass) {
  --quickstart-primary-color: #123456;
  --quickstart-secondary-color: #234567;
  --quickstart-font-family: Light Body, sans-serif;
  --quickstart-heading-font-family: Light Heading, serif;
  --quickstart-bg-color: #f0f4f9;
  --quickstart-bg-image: none;
  --quickstart-border-radius: 24px;
  --quickstart-card-shadow: none;
}

html.kcDarkModeClass,
body.kcDarkModeClass {
  --quickstart-primary-color: #abcdef;
  --quickstart-secondary-color: #bcdef0;
  --quickstart-font-family: Dark Body, sans-serif;
  --quickstart-heading-font-family: Dark Heading, serif;
  --quickstart-bg-color: #1e1f20;
  --quickstart-bg-image: none;
  --quickstart-border-radius: 0;
  --quickstart-card-shadow: 0 8px 32px rgba(0,0,0,0.30);
}`,
      stylesCss: '',
      customCss: '',
      messagesPropertiesText: '',
    })

    expect(parsed?.light?.colorPresetPrimaryColor).toBe('#123456')
    expect(parsed?.light?.colorPresetSecondaryColor).toBe('#234567')
    expect(parsed?.light?.colorPresetFontFamily).toBe('Light Body, sans-serif')
    expect(parsed?.light?.colorPresetHeadingFontFamily).toBe('Light Heading, serif')
    expect(parsed?.light?.colorPresetBgColor).toBe('#f0f4f9')
    expect(parsed?.light?.colorPresetBorderRadius).toBe('pill')
    expect(parsed?.light?.colorPresetCardShadow).toBe('none')
    expect(parsed?.dark?.colorPresetPrimaryColor).toBe('#abcdef')
    expect(parsed?.dark?.colorPresetSecondaryColor).toBe('#bcdef0')
    expect(parsed?.dark?.colorPresetFontFamily).toBe('Dark Body, sans-serif')
    expect(parsed?.dark?.colorPresetHeadingFontFamily).toBe('Dark Heading, serif')
    expect(parsed?.dark?.colorPresetBgColor).toBe('#1e1f20')
    expect(parsed?.dark?.colorPresetBorderRadius).toBe('sharp')
    expect(parsed?.dark?.colorPresetCardShadow).toBe('strong')
  })
})
