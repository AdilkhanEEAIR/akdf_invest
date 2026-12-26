"use client";

import { useQueryClient } from "@tanstack/react-query";
import { UserPlus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys, createWalkIn } from "@/entities/application";
import { CompanyCreateForm } from "@/features/company-edit";
import { useRouter } from "@/shared/i18n";
import { Button, Sheet } from "@/shared/ui";

export function WalkInButton() {
  const t = useTranslations("pages.analyst-applications.walkIn");
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);

  return (
    <>
      <Button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        <UserPlus aria-hidden="true" />
        {t("open")}
      </Button>
      <Sheet
        open={open}
        onOpenChange={setOpen}
        title={t("title")}
        description={t("description")}
        closeLabel={t("close")}
      >
        <CompanyCreateForm
          create={async (company) => {
            const application = await createWalkIn(company);
            void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
            router.push(`/analyst/applications/${application.id}/edit`);
          }}
          note={<p className="text-xs text-fg-muted">{t("known")}</p>}
        />
      </Sheet>
    </>
  );
}
