export const BRANDING_OPTIONS = {
  layout: ["card", "horizontal", "split"],
  cardRadius: ["sharp", "rounded", "pill"],
  cardShadow: ["none", "subtle", "strong"],
  fontFamily: ["system-ui", "sans-serif", "serif", "monospace"],
  headingFontFamily: ["system-ui", "sans-serif", "serif", "monospace"],
} as const;

export const BRANDING_FIELDS = [
  "layout",
  "primaryColor",
  "secondaryColor",
  "backgroundColor",
  "cardRadius",
  "cardShadow",
  "fontFamily",
  "headingFontFamily",
] as const;

export type BrandingField = (typeof BRANDING_FIELDS)[number];
export type Branding = Partial<Record<BrandingField, string>>;
export const MAX_PRESET_BYTES = 4096;

export function isPrimaryColor(value: unknown): value is string {
  return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);
}

function isBrandingValue(
  field: BrandingField,
  value: unknown,
): value is string {
  if (typeof value !== "string") return false;
  if (field in BRANDING_OPTIONS) {
    return (
      BRANDING_OPTIONS[
        field as keyof typeof BRANDING_OPTIONS
      ] as readonly string[]
    ).includes(value);
  }
  return isPrimaryColor(value);
}

/** Lenient at a host boundary (existing settings can have unsupported values). */
export function readBranding(
  raw: Record<string, unknown> | null | undefined,
): Branding {
  const values: Branding = {};
  for (const field of BRANDING_FIELDS) {
    const value = raw?.[field];
    if (isBrandingValue(field, value)) values[field] = value;
  }
  return values;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function parseBrandingPreset(json: string): {
  version: 1 | 2;
  branding: Branding;
} {
  const raw: unknown = JSON.parse(json);
  if (!isRecord(raw) || Object.keys(raw).length !== 2)
    throw new Error("Invalid branding preset");
  if (
    raw.version === 1 &&
    (raw.primaryColor === null || isPrimaryColor(raw.primaryColor))
  ) {
    return {
      version: 1,
      branding:
        raw.primaryColor === null ? {} : { primaryColor: raw.primaryColor },
    };
  }
  if (raw.version === 2 && isRecord(raw.branding)) {
    const values = readBranding(raw.branding);
    if (Object.keys(values).length === Object.keys(raw.branding).length)
      return { version: 2, branding: values };
  }
  throw new Error("Unsupported branding preset");
}

export function serializeBrandingPreset(branding: Branding): string {
  return (
    JSON.stringify({ version: 2, branding: readBranding(branding) }, null, 2) +
    "\n"
  );
}

const radius: Record<string, string> = {
  sharp: "0px",
  rounded: "8px",
  pill: "24px",
};
const shadow: Record<string, string> = {
  none: "none",
  subtle: "0 2px 8px rgba(0,0,0,0.10)",
  strong: "0 8px 32px rgba(0,0,0,0.25)",
};

const layouts: Record<string, Record<string, string>> = {
  horizontal: {
    columns: "minmax(12rem,1fr) minmax(20rem,1.15fr)",
    areas: '"header main"',
    width: "min(65rem,100% - 3rem)",
    gap: "clamp(1rem,4vw,4rem)",
    align: "center",
    "brand-padding": "0",
    "brand-background": "transparent",
  },
  split: {
    columns: "minmax(20rem,1fr) minmax(20rem,1fr)",
    areas: '"main header"',
    width: "min(90rem,100% - 3rem)",
    gap: "0",
    align: "stretch",
    "brand-padding": "clamp(1rem,5vw,5rem)",
    "brand-background":
      "color-mix(in srgb,var(--quickstart-primary-color,#0f62fe) 40%,#161616)",
  },
};

export function buildBrandingTokens(input: Branding): Record<string, string> {
  const branding = readBranding(input);
  const tokens: Record<string, string> = {};
  for (const [field, variable] of [
    ["primaryColor", "--quickstart-primary-color"],
    ["secondaryColor", "--quickstart-secondary-color"],
    ["backgroundColor", "--quickstart-bg-color"],
  ] as const) {
    const value = branding[field];
    if (value) {
      tokens[variable] = value;
      tokens[variable + "-light"] = value;
      tokens[variable + "-dark"] = value;
    }
  }
  if (branding.primaryColor) {
    const [r, g, b] = [1, 3, 5].map((index) => {
      const srgb =
        parseInt(branding.primaryColor!.slice(index, index + 2), 16) / 255;
      return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
    });
    tokens["--quickstart-primary-invert-l"] =
      0.2126 * r + 0.7152 * g + 0.0722 * b > Math.sqrt(0.0525) - 0.05
        ? "0%"
        : "100%";
  }
  if (branding.backgroundColor) tokens["--quickstart-bg-image"] = "none";
  if (branding.cardRadius)
    tokens["--quickstart-border-radius"] = radius[branding.cardRadius];
  if (branding.cardShadow)
    tokens["--quickstart-card-shadow"] = shadow[branding.cardShadow];
  if (branding.fontFamily)
    tokens["--quickstart-font-family"] = branding.fontFamily;
  if (branding.headingFontFamily)
    tokens["--quickstart-heading-font-family"] = branding.headingFontFamily;
  for (const [key, value] of Object.entries(
    layouts[branding.layout ?? ""] ?? {},
  )) {
    tokens["--quickstart-layout-" + key] = value;
  }
  return tokens;
}

type Declarations = Map<string, { value: string; priority: string }>;
const prior = new WeakMap<HTMLElement, Declarations>();

export function applyBrandingTokens(root: HTMLElement, branding: Branding) {
  const previous = prior.get(root) ?? new Map();
  const next = buildBrandingTokens(branding);
  for (const [name, { value, priority }] of previous) {
    if (!(name in next)) {
      if (value) root.style.setProperty(name, value, priority);
      else root.style.removeProperty(name);
      previous.delete(name);
    }
  }
  for (const [name, value] of Object.entries(next)) {
    if (!previous.has(name)) {
      previous.set(name, {
        value: root.style.getPropertyValue(name),
        priority: root.style.getPropertyPriority(name),
      });
    }
    root.style.setProperty(name, value);
  }
  prior.set(root, previous);
}
