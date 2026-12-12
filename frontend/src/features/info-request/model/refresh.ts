import type { QueryClient } from "@tanstack/react-query";
import { applicationKeys } from "@/entities/application";
import { infoRequestKeys } from "@/entities/info-request";

export function refreshAfterInfoRequest(queryClient: QueryClient, applicationId: string) {
  for (const queryKey of [
    infoRequestKeys.list(applicationId),
    applicationKeys.detail(applicationId),
    applicationKeys.history(applicationId),
    applicationKeys.lists(),
  ]) {
    void queryClient.invalidateQueries({ queryKey });
  }
}
