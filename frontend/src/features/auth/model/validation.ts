export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const INN_PATTERN = /^\d{14}$/;
export const PHONE_PATTERN = /^\+996\d{9}$/;
export const URL_PATTERN = /^https?:\/\/\S+$/;
export const PASSWORD_MIN_LENGTH = 10;
export const legalForms = ["llc", "jsc_open", "jsc_closed", "cooperative", "other"] as const;
