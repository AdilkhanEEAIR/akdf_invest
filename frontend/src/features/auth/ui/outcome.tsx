import type { ReactNode } from "react";
import { Link } from "@/shared/i18n";
import { buttonVariants } from "@/shared/ui";

export function Outcome({
  icon,
  title,
  text,
  href,
  action,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  href: string;
  action: string;
}) {
  return (
    <div role="status" className="flex flex-col items-start gap-3 rounded-2xl bg-sunken p-5">
      <span className="grid size-11 place-items-center rounded-full bg-brand-subtle text-fg-brand">
        {icon}
      </span>
      <p className="font-semibold text-fg">{title}</p>
      <p className="text-sm text-fg-muted">{text}</p>
      <Link href={href} className={buttonVariants({ size: "lg", className: "w-full rounded-xl" })}>
        {action}
      </Link>
    </div>
  );
}
