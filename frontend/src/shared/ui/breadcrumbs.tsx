import { ArrowLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";

export interface Crumb {
  label: string;
  href: string;
}

interface BreadcrumbsProps {
  items: readonly Crumb[];
  current: string;
}

export function Breadcrumbs({ items, current }: BreadcrumbsProps) {
  const t = useTranslations("shared.breadcrumbs");
  const last = items.length - 1;

  return (
    <nav aria-label={t("label")}>
      <ol className="flex flex-wrap items-center gap-x-2 text-sm">
        {items.map((item, index) => (
          <li
            key={item.href}
            className={
              index === last
                ? "flex min-w-0 items-center gap-2"
                : "hidden min-w-0 items-center gap-2 @min-[40rem]:flex"
            }
          >
            <Link
              href={item.href}
              className="inline-flex min-h-6 items-center gap-1.5 rounded font-medium text-fg-muted transition-colors duration-(--duration-fast) hover:text-fg-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand"
            >
              <ArrowLeft aria-hidden="true" className="size-4 shrink-0 @min-[40rem]:hidden" />
              {item.label}
            </Link>
            <span aria-hidden="true" className="hidden text-fg-muted @min-[40rem]:inline">
              /
            </span>
          </li>
        ))}
        <li aria-current="page" className="hidden text-fg @min-[40rem]:block">
          {current}
        </li>
      </ol>
    </nav>
  );
}
