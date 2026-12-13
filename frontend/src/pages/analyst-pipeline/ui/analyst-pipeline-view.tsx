"use client";

import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { usePathname, useRouter } from "@/shared/i18n";
import { ToggleChip } from "@/shared/ui";
import { ApplicationPipeline } from "@/widgets/application-pipeline";

export function AnalystPipelineView() {
  const t = useTranslations("pages.analyst-pipeline");
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const mine = searchParams?.get("mine") === "1";
  const [now] = useState(() => new Date());

  return (
    <div className="flex flex-col gap-4">
      <ToggleChip
        pressed={mine}
        className="self-start"
        onPressedChange={(pressed) => {
          router.replace(pressed ? `${pathname}?mine=1` : pathname);
        }}
      >
        {t("mine")}
      </ToggleChip>
      <ApplicationPipeline mine={mine} now={now} />
    </div>
  );
}
