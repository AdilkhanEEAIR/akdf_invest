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
      <ul className="inline-flex max-w-full gap-1 rounded-[14px] border border-line bg-surface p-1 shadow-disc">
        {sections.map(({ id, href }) => (
          <li key={id} className="min-w-0">
            <Link
              href={href}
              aria-current={id === current ? "page" : undefined}
              className={cn(
                "flex min-h-10 items-center rounded-[10px] px-4 text-sm font-medium transition-colors duration-(--duration-fast) focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-line-brand",
                id === current
                  ? "bg-brand text-fg-on-brand"
                  : "text-fg-muted hover:bg-brand-subtle hover:text-fg",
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
