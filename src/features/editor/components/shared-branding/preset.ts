export type BrandingPreset = {
  version: 1;
  primaryColor: string | null;
};

export const MAX_PRESET_BYTES = 4096;

export function isPrimaryColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

export function parseBrandingPreset(json: string): BrandingPreset {
  const raw: unknown = JSON.parse(json);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) {
    throw new Error("Invalid branding preset");
  }
  const candidate = raw as Record<string, unknown>;
  if (
    Object.keys(candidate).length !== 2 ||
    candidate.version !== 1 ||
    (candidate.primaryColor !== null && !isPrimaryColor(candidate.primaryColor))
  ) {
    throw new Error("Unsupported branding preset");
  }
  return { version: 1, primaryColor: candidate.primaryColor };
}

export function serializeBrandingPreset(primaryColor: string | null): string {
  if (primaryColor !== null && !isPrimaryColor(primaryColor)) {
    throw new Error("Invalid primary color");
  }
  return JSON.stringify({ version: 1, primaryColor }, null, 2) + "\n";
}
