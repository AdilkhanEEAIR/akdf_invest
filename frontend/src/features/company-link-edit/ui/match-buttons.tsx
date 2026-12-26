"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { companyLinkKeys, decideMatch, type LinkItem } from "@/entities/company-link";
import { Button, FormError, useErrorMessage } from "@/shared/ui";

export function MatchButtons({ applicationId, item }: { applicationId: string; item: LinkItem }) {
  const t = useTranslations("features.company-link-edit.match");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const decide = useMutation({
    mutationFn: (isSame: boolean) =>
      decideMatch(applicationId, {
        participant_id: item.participant.id,
        other_id: item.other.id,
        is_same: isSame,
      }),
    onSuccess: (links) => {
      queryClient.setQueryData(companyLinkKeys.detail(applicationId), links);
    },
  });
  if (item.match === "exact") {
    return null;
  }
  const names = { name: item.participant.name, company: item.other.name };
  const same = t(item.participant.kind === "company" ? "sameCompany" : "same");
  const answer = (isSame: boolean) => (
    <Button
      type="button"
      variant="outline"
      size="sm"
      aria-label={`${isSame ? same : t("different")}: ${t(isSame ? "sameFor" : "differentFor", names)}`}
      disabled={decide.isPending}
      onClick={() => {
        decide.mutate(isSame);
      }}
    >
      {isSame ? same : t("different")}
    </Button>
  );

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap gap-2">
        {item.match === "confirmed" ? null : answer(true)}
        {item.match === "rejected" ? null : answer(false)}
      </div>
      <FormError message={decide.error ? errorMessage(decide.error) : undefined} />
    </div>
  );
}
