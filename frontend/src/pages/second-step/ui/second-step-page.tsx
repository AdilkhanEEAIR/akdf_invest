import { getLocale, getTranslations } from "next-intl/server";
import { roleHomePath } from "@/entities/session";
import { redirect } from "@/shared/i18n";
import { AuthShell } from "@/widgets/auth-shell";
import { getServerSession } from "@/widgets/cabinet-layout";
import { RequiredSecondStep } from "./required-second-step";

export async function SecondStepPage() {
  const locale = await getLocale();
  const session = await getServerSession();
  if (!session) {
    return redirect({ href: "/login", locale });
  }
  if (!session.second_step_required) {
    return redirect({ href: roleHomePath(session.user.role), locale });
  }
  const t = await getTranslations("pages.second-step");

  return (
    <AuthShell>
      <header className="flex flex-col gap-3">
        <p className="text-sm font-semibold text-fg-brand">{t("eyebrow")}</p>
        <h1 className="font-serif text-4xl font-semibold tracking-tight text-fg">{t("title")}</h1>
        <p className="text-fg-muted">{t("description")}</p>
      </header>
      <RequiredSecondStep home={roleHomePath(session.user.role)} />
    </AuthShell>
  );
}
