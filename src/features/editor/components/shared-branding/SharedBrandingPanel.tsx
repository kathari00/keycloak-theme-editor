import { useId, useRef, useState } from "react";
import {
  BRANDING_FIELDS,
  BRANDING_OPTIONS,
  isPrimaryColor,
  MAX_PRESET_BYTES,
  parseBrandingPreset,
  serializeBrandingPreset,
  type Branding,
  type BrandingField,
} from "./preset";
import "./shared-branding.css";

const defaults = {
  layout: "Layout",
  card: "Card",
  horizontal: "Horizontal",
  split: "Split",
  primaryColor: "Primary color",
  secondaryColor: "Secondary color",
  backgroundColor: "Background color",
  cardRadius: "Border radius",
  cardShadow: "Card shadow",
  fontFamily: "Text font",
  headingFontFamily: "Heading font",
  themeDefault: "Theme default",
  picker: "Pick color",
  importPreset: "Import preset",
  exportPreset: "Export preset",
  invalidColor: "Enter a six-digit hex color (for example #0066CC).",
  invalidPreset: "This file is not a supported branding preset.",
};

export type SharedBrandingPanelProps = {
  branding: Branding;
  onBrandingChange: (
    value: Branding,
    options: { fields: readonly BrandingField[]; isPortableImport: boolean },
  ) => void;
  disabled?: boolean;
  labels?: Partial<typeof defaults>;
  hideFields?: readonly BrandingField[];
};

function ColorField({
  name,
  label,
  value,
  copy,
  change,
}: {
  name: BrandingField;
  label: string;
  value?: string;
  copy: typeof defaults;
  change: (value?: string) => void;
}) {
  const id = useId();
  const [uncommitted, setUncommitted] = useState<string | null>(null);
  return (
    <div>
      <label htmlFor={id}>{label}</label>
      <div className="kc-shared-branding__row">
        <input
          id={id}
          aria-invalid={uncommitted !== null}
          aria-describedby={uncommitted === null ? undefined : `${id}-error`}
          type="text"
          maxLength={7}
          pattern="#[0-9A-Fa-f]{6}"
          value={uncommitted ?? value ?? ""}
          placeholder={copy.themeDefault}
          data-testid={
            name === "primaryColor"
              ? "quick-theme-hex"
              : `quick-theme-${testName(name)}`
          }
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (next === "" || isPrimaryColor(next)) {
              setUncommitted(null);
              change(next || undefined);
            } else {
              setUncommitted(next);
            }
          }}
        />
        <input
          type="color"
          aria-label={`${copy.picker}: ${label}`}
          value={value ?? "#0066CC"}
          onChange={(event) => {
            setUncommitted(null);
            change(event.currentTarget.value);
          }}
        />
      </div>
      {uncommitted !== null && (
        <span id={`${id}-error`} role="alert">
          {copy.invalidColor}
        </span>
      )}
    </div>
  );
}

function testName(name: string) {
  return name.replace(/[A-Z]/g, (letter) => "-" + letter.toLowerCase());
}

export function SharedBrandingPanel({
  branding,
  onBrandingChange,
  disabled,
  labels,
  hideFields = [],
}: SharedBrandingPanelProps) {
  const copy = { ...defaults, ...labels };
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState(false);
  const [generation, setGeneration] = useState(0);

  function change(
    name: BrandingField,
    value?: string,
    isPortableImport = false,
  ) {
    const next = { ...branding };
    if (value) next[name] = value;
    else delete next[name];
    onBrandingChange(next, { fields: [name], isPortableImport });
  }

  async function importPreset(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > MAX_PRESET_BYTES) throw new Error("Preset too large");
      const imported = parseBrandingPreset(await file.text());
      setImportError(false);
      setGeneration((prev) => prev + 1);
      if (imported.version === 1) {
        change("primaryColor", imported.branding.primaryColor, true);
      } else {
        onBrandingChange(imported.branding, {
          fields: BRANDING_FIELDS,
          isPortableImport: true,
        });
      }
    } catch {
      setImportError(true);
    }
  }

  function exportPreset() {
    // Invalid text is not part of the portable preset; avoid exporting stale values.
    if (
      field.current?.closest("fieldset")?.querySelector('[aria-invalid="true"]')
    )
      return;
    const blob = new Blob([serializeBrandingPreset(branding)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "keycloak-branding.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  return (
    <fieldset className="kc-shared-branding" disabled={disabled}>
      <div className="kc-shared-branding__fields">
        {BRANDING_FIELDS.filter((name) => !hideFields.includes(name)).map(
          (name) => {
            if (!(name in BRANDING_OPTIONS)) {
              return (
                <ColorField
                  key={`${name}-${generation}`}
                  name={name}
                  label={copy[name]}
                  value={branding[name]}
                  copy={copy}
                  change={(value) => change(name, value)}
                />
              );
            }
            const options =
              BRANDING_OPTIONS[name as keyof typeof BRANDING_OPTIONS];
            const inputId = `${id}-${name}`;
            return (
              <div key={name}>
                <label htmlFor={inputId}>{copy[name]}</label>
                <select
                  id={inputId}
                  value={branding[name] ?? ""}
                  data-testid={`quick-theme-${testName(name)}`}
                  onChange={(event) =>
                    change(name, event.currentTarget.value || undefined)
                  }
                >
                  <option value="">{copy.themeDefault}</option>
                  {options.map((value) => (
                    <option key={value} value={value}>
                      {value === "card" ||
                      value === "horizontal" ||
                      value === "split"
                        ? copy[value]
                        : value[0].toUpperCase() + value.slice(1)}
                    </option>
                  ))}
                </select>
              </div>
            );
          },
        )}
      </div>
      <div className="kc-shared-branding__row">
        <button type="button" onClick={() => field.current?.click()}>
          {copy.importPreset}
        </button>
        <input
          ref={field}
          type="file"
          hidden
          accept=".json,application/json"
          data-testid="quick-theme-preset-file"
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = "";
            void importPreset(file);
          }}
        />
        <button
          type="button"
          onClick={exportPreset}
          data-testid="quick-theme-preset-export"
        >
          {copy.exportPreset}
        </button>
      </div>
      {importError && <span role="alert">{copy.invalidPreset}</span>}
    </fieldset>
  );
}
