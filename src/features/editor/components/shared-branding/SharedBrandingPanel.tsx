import { useId, useRef, useState } from "react";
import {
  isPrimaryColor,
  MAX_PRESET_BYTES,
  parseBrandingPreset,
  serializeBrandingPreset,
} from "./preset";
import "./shared-branding.css";

const defaults = {
  primaryColor: "Primary color",
  placeholder: "Inherited",
  picker: "Pick primary color",
  inherit: "Use inherited color",
  importPreset: "Import preset",
  exportPreset: "Export preset",
  invalidColor: "Enter a six-digit hex color (for example #0066CC).",
  invalidPreset: "This file is not a supported branding preset.",
};

export type SharedBrandingPanelProps = {
  primaryColor: string | null;
  fallbackColor?: string;
  disabled?: boolean;
  onPrimaryColorChange: (value: string | null) => void;
  labels?: Partial<typeof defaults>;
};

export function SharedBrandingPanel({
  primaryColor,
  fallbackColor,
  disabled,
  onPrimaryColorChange,
  labels,
}: SharedBrandingPanelProps) {
  const copy = { ...defaults, ...labels };
  const id = useId();
  const field = useRef<HTMLInputElement>(null);
  const [uncommitted, setUncommitted] = useState<string | null>(null);
  const [importError, setImportError] = useState(false);
  const value = uncommitted ?? primaryColor ?? "";
  const swatch =
    primaryColor ?? (isPrimaryColor(fallbackColor) ? fallbackColor : "#0066CC");

  async function importPreset(file: File | undefined) {
    if (!file) return;
    try {
      if (file.size > MAX_PRESET_BYTES) throw new Error("Preset too large");
      const imported = parseBrandingPreset(await file.text());
      setUncommitted(null);
      setImportError(false);
      onPrimaryColorChange(imported.primaryColor);
    } catch {
      setImportError(true);
    }
  }

  function exportPreset() {
    const blob = new Blob([serializeBrandingPreset(primaryColor)], {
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
    <div className="kc-shared-branding">
      <label htmlFor={id}>{copy.primaryColor}</label>
      <div className="kc-shared-branding__row">
        <input
          id={id}
          aria-invalid={uncommitted !== null}
          aria-describedby={uncommitted === null ? undefined : `${id}-error`}
          type="text"
          maxLength={7}
          pattern="#[0-9A-Fa-f]{6}"
          value={value}
          placeholder={copy.placeholder}
          data-testid="quick-theme-hex"
          disabled={disabled}
          onChange={(event) => {
            const next = event.currentTarget.value;
            if (next === "" || isPrimaryColor(next)) {
              setUncommitted(null);
              onPrimaryColorChange(next === "" ? null : next);
            } else {
              setUncommitted(next);
            }
          }}
        />
        <input
          type="color"
          aria-label={copy.picker}
          value={swatch}
          disabled={disabled}
          onChange={(event) => {
            setUncommitted(null);
            onPrimaryColorChange(event.currentTarget.value);
          }}
        />
      </div>
      {uncommitted !== null && (
        <span id={`${id}-error`} role="alert">
          {copy.invalidColor}
        </span>
      )}
      <div className="kc-shared-branding__row">
        <button
          type="button"
          disabled={disabled || (primaryColor === null && uncommitted === null)}
          onClick={() => {
            setUncommitted(null);
            onPrimaryColorChange(null);
          }}
        >
          {copy.inherit}
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => field.current?.click()}
        >
          {copy.importPreset}
        </button>
        <input
          ref={field}
          type="file"
          hidden
          disabled={disabled}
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
          disabled={disabled || uncommitted !== null}
          onClick={exportPreset}
          data-testid="quick-theme-preset-export"
        >
          {copy.exportPreset}
        </button>
      </div>
      {importError && <span role="alert">{copy.invalidPreset}</span>}
    </div>
  );
}
