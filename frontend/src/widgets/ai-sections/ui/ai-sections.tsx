import { useTranslations } from "next-intl";
import { Link } from "@/shared/i18n";
import { cn } from "@/shared/lib";

const sections = [
  { id: "providers", href: "/admin/ai" },
  { id: "knowledge", href: "/admin/knowledge" },
] as const;

export function AiSections({ current }: { current: (typeof sections)[number]["id"] }) {
  const t = useTranslations("widgets.ai-sections");

  return (
    <nav aria-label={t("label")}>
      <ul className="inline-flex max-w-full rounded-lg border border-line-field p-0.5">
        {sections.map(({ id, href }) => (
          <li key={id} className="min-w-0">
            <Link
              href={href}
              aria-current={id === current ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-line-brand",
                id === current ? "bg-brand text-fg-on-brand" : "text-fg-muted hover:text-fg",
              )}
            >
              {t(id)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
