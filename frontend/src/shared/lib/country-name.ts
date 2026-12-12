const overrides: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  KG: { ru: "Кыргызстан", ky: "Кыргызстан", en: "Kyrgyzstan" },
};

const COUNTRY_CODE = /^[A-Z]{2}$/;

export function isCountryCode(value: string): boolean {
  return COUNTRY_CODE.test(value);
}

export function countryName(code: string, locale: string): string {
  const override = overrides[code]?.[locale];
  if (override) {
    return override;
  }
  try {
    return new Intl.DisplayNames([locale], { type: "region" }).of(code) ?? code;
  } catch {
    return code;
  }
}
