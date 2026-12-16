export interface DateFormatter {
  format: (value: Date) => string;
}

export interface NumberFormatter {
  format: (value: number) => string;
}

type DateStyle = NonNullable<Intl.DateTimeFormatOptions["dateStyle"]>;

interface DateParts {
  year: number;
  month: number;
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  second: number;
}

const KYRGYZ = "ky";
const NUMBER_BASE = "ru";

const MONTHS = [
  "январь",
  "февраль",
  "март",
  "апрель",
  "май",
  "июнь",
  "июль",
  "август",
  "сентябрь",
  "октябрь",
  "ноябрь",
  "декабрь",
] as const;

const MONTHS_SHORT = [
  "янв.",
  "фев.",
  "мар.",
  "апр.",
  "май",
  "июн.",
  "июл.",
  "авг.",
  "сен.",
  "окт.",
  "ноя.",
  "дек.",
] as const;

const WEEKDAYS = [
  "жекшемби",
  "дүйшөмбү",
  "шейшемби",
  "шаршемби",
  "бейшемби",
  "жума",
  "ишемби",
] as const;

const WEEKDAYS_NARROW = ["Ж", "Д", "Ш", "Ш", "Б", "Ж", "И"] as const;

const COMPACT: Readonly<Record<string, string>> = { "тыс.": "миң", млрд: "млд" };

function two(value: number): string {
  return String(value).padStart(2, "0");
}

function readParts(value: Date, timeZone: string | undefined): DateParts {
  const formatter = new Intl.DateTimeFormat("en-US", {
    ...(timeZone === undefined ? {} : { timeZone }),
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  });
  const parts = new Map(
    formatter.formatToParts(value).map((part) => [part.type, Number(part.value)] as const),
  );
  const year = parts.get("year") ?? 0;
  const month = parts.get("month") ?? 1;
  const day = parts.get("day") ?? 1;
  return {
    year,
    month,
    day,
    weekday: new Date(Date.UTC(year, month - 1, day)).getUTCDay(),
    hour: (parts.get("hour") ?? 0) % 24,
    minute: parts.get("minute") ?? 0,
    second: parts.get("second") ?? 0,
  };
}

function monthName(parts: DateParts): string {
  return MONTHS[parts.month - 1] ?? "";
}

function kyrgyzDate(parts: DateParts, style: DateStyle): string {
  switch (style) {
    case "full":
      return `${String(parts.year)}-ж., ${String(parts.day)}-${monthName(parts)}, ${WEEKDAYS[parts.weekday] ?? ""}`;
    case "long":
      return `${String(parts.year)}-ж., ${String(parts.day)}-${monthName(parts)}`;
    case "medium":
      return `${String(parts.year)}-ж., ${String(parts.day)}-${MONTHS_SHORT[parts.month - 1] ?? ""}`;
    case "short":
      return `${String(parts.day)}/${String(parts.month)}/${two(parts.year % 100)}`;
  }
}

function kyrgyzTime(parts: DateParts, style: "medium" | "short"): string {
  const time = `${two(parts.hour)}:${two(parts.minute)}`;
  return style === "medium" ? `${time}:${two(parts.second)}` : time;
}

const CONTROL_KEYS = new Set(["timeZone", "dateStyle", "timeStyle"]);

function fieldsOf(options: Intl.DateTimeFormatOptions): Map<string, unknown> {
  return new Map(
    Object.entries(options).filter(([key, value]) => !CONTROL_KEYS.has(key) && value !== undefined),
  );
}

function hasOnly(fields: Map<string, unknown>, expected: Readonly<Record<string, string>>) {
  const wanted = Object.entries(expected);
  return fields.size === wanted.length && wanted.every(([key, value]) => fields.get(key) === value);
}

function kyrgyzRenderer(
  options: Intl.DateTimeFormatOptions,
): ((parts: DateParts) => string) | null {
  const { dateStyle, timeStyle } = options;
  const fields = fieldsOf(options);
  if (dateStyle !== undefined || timeStyle !== undefined) {
    if (fields.size > 0 || timeStyle === "full" || timeStyle === "long") {
      return null;
    }
    return (parts) =>
      [
        dateStyle === undefined ? null : kyrgyzDate(parts, dateStyle),
        timeStyle === undefined ? null : kyrgyzTime(parts, timeStyle),
      ]
        .filter((piece) => piece !== null)
        .join(" ");
  }
  if (hasOnly(fields, { weekday: "narrow" })) {
    return (parts) => WEEKDAYS_NARROW[parts.weekday] ?? "";
  }
  if (hasOnly(fields, { weekday: "long" })) {
    return (parts) => WEEKDAYS[parts.weekday] ?? "";
  }
  if (hasOnly(fields, { month: "long" })) {
    return (parts) => {
      const name = monthName(parts);
      return name.charAt(0).toUpperCase() + name.slice(1);
    };
  }
  if (hasOnly(fields, { day: "numeric", month: "long" })) {
    return (parts) => `${String(parts.day)}-${monthName(parts)}`;
  }
  if (hasOnly(fields, { day: "numeric", month: "long", year: "numeric" })) {
    return (parts) => kyrgyzDate(parts, "long");
  }
  if (hasOnly(fields, { hour: "2-digit", minute: "2-digit" })) {
    return (parts) => kyrgyzTime(parts, "short");
  }
  return null;
}

export function dateTimeFormat(
  locale: string,
  options: Intl.DateTimeFormatOptions = {},
): DateFormatter {
  const render = locale === KYRGYZ ? kyrgyzRenderer(options) : null;
  if (render === null) {
    return new Intl.DateTimeFormat(locale, options);
  }
  return {
    format: (value) => render(readParts(value, options.timeZone)),
  };
}

export function numberFormat(
  locale: string,
  options: Intl.NumberFormatOptions = {},
): NumberFormatter {
  if (locale !== KYRGYZ) {
    return new Intl.NumberFormat(locale, options);
  }
  const base = new Intl.NumberFormat(
    NUMBER_BASE,
    options.style === "currency" && options.currencyDisplay === undefined
      ? { ...options, currencyDisplay: "code" }
      : options,
  );
  return {
    format: (value) => {
      const parts = base.formatToParts(value);
      return parts
        .map((part, index) => {
          if (part.type === "compact") {
            return COMPACT[part.value] ?? part.value;
          }
          if (part.type === "literal" && parts[index + 1]?.type === "percentSign") {
            return "";
          }
          return part.value;
        })
        .join("");
    },
  };
}
