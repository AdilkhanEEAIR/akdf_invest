import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { companyLinksSchema, type CompanyLinks, type NewLink } from "../model/schema";

export const companyLinkKeys = {
  all: ["company-links"] as const,
  detail: (applicationId: string) => [...companyLinkKeys.all, applicationId] as const,
};

const path = (applicationId: string) => `/applications/${applicationId}/company-links`;

export function useCompanyLinks(applicationId: string) {
  return useQuery({
    queryKey: companyLinkKeys.detail(applicationId),
    queryFn: (): Promise<CompanyLinks> =>
      apiRequest(path(applicationId), { schema: companyLinksSchema }),
  });
}

export function addCompanyLink(applicationId: string, link: NewLink): Promise<CompanyLinks> {
  return apiRequest(path(applicationId), {
    method: "POST",
    body: link,
    schema: companyLinksSchema,
  });
}

export function removeCompanyLink(applicationId: string, linkId: string): Promise<CompanyLinks> {
  return apiRequest(`${path(applicationId)}/${linkId}`, {
    method: "DELETE",
    schema: companyLinksSchema,
  });
}

export function decideMatch(
  applicationId: string,
  decision: { participant_id: string; other_id: string; is_same: boolean },
): Promise<CompanyLinks> {
  return apiRequest(`${path(applicationId)}/matches`, {
    method: "PUT",
    body: decision,
    schema: companyLinksSchema,
  });
}
