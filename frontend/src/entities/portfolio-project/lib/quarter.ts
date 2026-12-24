import { useTranslations } from "next-intl";

const ROMAN = ["I", "II", "III", "IV"] as const;

export function quarterOf(date: string): string {
  const [year = "", month = "1"] = date.split("-");
  return `${year}-Q${String(Math.ceil(Number(month) / 3))}`;
}

export function nextQuarter(period: string): string {
  const year = Number(period.slice(0, 4));
  const quarter = Number(period.slice(6));
  return quarter === 4 ? `${String(year + 1)}-Q1` : `${String(year)}-Q${String(quarter + 1)}`;
}

export function quartersBetween(first: string, last: string): string[] {
  const quarters: string[] = [];
  let current = first;
  while (current <= last) {
    quarters.push(current);
    current = nextQuarter(current);
  }
  return quarters;
}

export function useQuarterName(): (period: string) => string {
  const t = useTranslations("entities.portfolio-project");
  return (period) => {
    const number = Number(period.slice(6));
    return t("quarter", {
      number,
      roman: ROMAN[number - 1] ?? String(number),
      year: period.slice(0, 4),
    });
  };
}
