"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { companyLinkKeys, removeCompanyLink, type ManualLink } from "@/entities/company-link";
import { Button, ConfirmDialog, FormError, useErrorMessage } from "@/shared/ui";

interface RemoveLinkButtonProps {
  applicationId: string;
  link: ManualLink;
}

export function RemoveLinkButton({ applicationId, link }: RemoveLinkButtonProps) {
  const t = useTranslations("features.company-link-edit.remove");
  const tConfirm = useTranslations("shared.confirm");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const remove = useMutation({
    mutationFn: () => removeCompanyLink(applicationId, link.id),
    onSuccess: (links) => {
      setAsking(false);
      queryClient.setQueryData(companyLinkKeys.detail(applicationId), links);
    },
  });

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="w-fit shrink-0"
        aria-label={t("openFor", { name: link.name })}
        onClick={() => {
          setAsking(true);
        }}
      >
        {t("open")}
      </Button>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={t("title", { name: link.name })}
        description={t("description")}
        confirmLabel={t("confirm")}
        cancelLabel={tConfirm("cancel")}
        tone="danger"
        pending={remove.isPending}
        onConfirm={() => {
          remove.mutate();
        }}
      >
        <FormError message={remove.error ? errorMessage(remove.error) : undefined} />
      </ConfirmDialog>
    </>
  );
}
