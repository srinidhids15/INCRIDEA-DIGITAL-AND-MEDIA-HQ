// Brand Kit sections. Only resources an authorised admin adds appear here; nothing is invented.
export const BRAND_KINDS = [
  { value: "logo", label: "Official logo files" },
  { value: "logo_variant", label: "Logo variation" },
  { value: "colour", label: "Brand colour" },
  { value: "typography", label: "Typography guideline" },
  { value: "font", label: "Font file / information" },
  { value: "poster_template", label: "Poster template" },
  { value: "social_template", label: "Social media template" },
  { value: "guideline", label: "Design guideline" },
  { value: "background", label: "Approved background" },
  { value: "reference", label: "Official branding reference" },
] as const;
export type BrandKind = (typeof BRAND_KINDS)[number]["value"];
export const brandKindLabel = (k: string) => BRAND_KINDS.find((x) => x.value === k)?.label ?? k;

export const BRAND_SECTIONS: { title: string; kinds: BrandKind[]; empty: string }[] = [
  { title: "Logos", kinds: ["logo", "logo_variant"], empty: "No other official logo files or variations have been added yet." },
  { title: "Colours", kinds: ["colour"], empty: "No official colour codes have been recorded yet." },
  { title: "Typography & fonts", kinds: ["typography", "font"], empty: "No official typography or font information has been provided yet." },
  { title: "Templates", kinds: ["poster_template", "social_template"], empty: "No approved poster or social media templates yet." },
  { title: "Guidelines", kinds: ["guideline"], empty: "No written guidelines yet (logo usage, minimum size, spacing, backgrounds, incorrect usage)." },
  { title: "Backgrounds & references", kinds: ["background", "reference"], empty: "No approved backgrounds or branding references yet." },
];

export const BRAND_FILE_TYPES = ["image/png", "image/jpeg", "image/webp", "image/svg+xml", "application/pdf", "application/zip", "font/ttf", "font/otf", "font/woff", "font/woff2"];
export const BRAND_MAX_MB = 25;
/** Fonts often arrive without a MIME type: accept them by extension. */
export function brandFileType(f: { name: string; type: string }): string | null {
  if (BRAND_FILE_TYPES.includes(f.type)) return f.type;
  const ext = f.name.split(".").pop()?.toLowerCase();
  return ext && ["ttf", "otf", "woff", "woff2"].includes(ext) ? `font/${ext}` : null;
}
export const HEX = /^#[0-9A-Fa-f]{6}$/;
