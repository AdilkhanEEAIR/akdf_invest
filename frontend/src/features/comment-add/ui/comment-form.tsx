"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { applicationKeys } from "@/entities/application";
import { addComment, commentKeys } from "@/entities/comment";
import { submitOnEnter } from "@/shared/lib";
import {
  Button,
  fieldA11yProps,
  FormError,
  FormField,
  Textarea,
  useErrorMessage,
  useToast,
} from "@/shared/ui";

export function CommentForm({ applicationId }: { applicationId: string }) {
  const t = useTranslations("features.comment-add");
  const toast = useToast();
  const tToast = useTranslations("shared.toast");
  const tEnter = useTranslations("shared.validation");
  const errorMessage = useErrorMessage();
  const queryClient = useQueryClient();
  const [body, setBody] = useState("");
  const adding = useMutation({
    mutationFn: () => addComment(applicationId, body.trim()),
    onSuccess: () => {
      toast.show({ title: tToast("commentAdded"), tone: "success" });
      setBody("");
      void queryClient.invalidateQueries({ queryKey: commentKeys.list(applicationId) });
      void queryClient.invalidateQueries({ queryKey: applicationKeys.tasks() });
    },
  });

  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        if (body.trim() && !adding.isPending) {
          adding.mutate();
        }
      }}
    >
      <FormField id="comment-body" label={t("label")} hint={tEnter("enterSends")}>
        <Textarea
          {...fieldA11yProps("comment-body", undefined, true)}
          rows={3}
          maxLength={4000}
          value={body}
          onKeyDown={submitOnEnter}
          onChange={(event) => {
            setBody(event.target.value);
          }}
        />
      </FormField>
      <FormError message={adding.error ? errorMessage(adding.error) : undefined} />
      <Button type="submit" className="self-start" disabled={adding.isPending || !body.trim()}>
        {t("submit")}
      </Button>
    </form>
  );
}
