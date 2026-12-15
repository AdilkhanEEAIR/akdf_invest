export const PHONE_PREFIX = "+996";
export const INN_LENGTH = 14;
const PHONE_DIGITS = 9;

export function phoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const rest = digits.startsWith("996") ? digits.slice(3) : digits.replace(/^0/, "");
  return PHONE_PREFIX + rest.slice(0, PHONE_DIGITS);
}

export function digitsInput(raw: string, max: number): string {
  return raw.replace(/\D/g, "").slice(0, max);
}
