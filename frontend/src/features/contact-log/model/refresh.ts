import type { QueryClient } from "@tanstack/react-query";
import { applicationKeys } from "@/entities/application";
import { contactKeys } from "@/entities/contact";

export function refreshAfterContact(queryClient: QueryClient, applicationId: string) {
  void queryClient.invalidateQueries({ queryKey: contactKeys.list(applicationId) });
  void queryClient.invalidateQueries({ queryKey: applicationKeys.lists() });
  void queryClient.invalidateQueries({ queryKey: applicationKeys.detail(applicationId) });
}
