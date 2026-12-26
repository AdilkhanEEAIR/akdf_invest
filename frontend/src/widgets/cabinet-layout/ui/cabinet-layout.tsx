import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { roleHomePath, type UserRole } from "@/entities/session";
import { Link, redirect } from "@/shared/i18n";
import { ForbiddenState, buttonVariants } from "@/shared/ui";
import { getNavMode } from "../api/nav-mode-cookie";
import { getServerSession } from "../api/server-session";
import { CabinetFooter } from "./cabinet-footer";
import { CabinetMobileNav } from "./cabinet-mobile-nav";
import { CabinetRail } from "./cabinet-rail";

interface CabinetLayoutProps {
  role: UserRole | "any";
  locale: Locale;
  children: ReactNode;
}

export async function CabinetLayout({ role, locale, children }: CabinetLayoutProps) {
  const session = await getServerSession();
  if (!session) {
    return redirect({ href: "/login", locale });
  }

  if (session.second_step_required) {
    return redirect({ href: "/second-step", locale });
  }

  if (role !== "any" && session.user.role !== role) {
    const t = await getTranslations({ locale, namespace: "shared.states" });
    return (
      <main className="mx-auto w-full max-w-2xl px-4 py-16">
        <ForbiddenState
          action={
            <Link
              href={roleHomePath(session.user.role)}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              {t("backToCabinet")}
            </Link>
          }
        />
      </main>
    );
  }

  const cabinet = session.user.role;
  const navMode = await getNavMode();

  return (
    <div data-cabinet={cabinet} className="flex min-h-[calc(100vh-4rem-1px)]">
      <CabinetRail role={cabinet} initialMode={navMode} />
      <div className="flex min-w-0 flex-1 flex-col">
        <main className="w-full flex-1 px-4 py-6 @min-[40rem]:px-8">
          <div className="mb-4 @min-[64rem]:hidden">
            <CabinetMobileNav role={cabinet} />
          </div>
          <div className="mx-auto w-full max-w-[90rem]">{children}</div>
        </main>
        <CabinetFooter />
      </div>
    </div>
  );
}
