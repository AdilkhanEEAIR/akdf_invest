import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import { siteVisitListSchema, siteVisitSchema, type SiteVisit } from "../model/schema";

export interface VisitInput {
  visited_on: string;
  participants: string;
  findings: string;
  photos: File[];
}

export function useSiteVisits(projectId: string) {
  return useQuery({
    queryKey: ["portfolio", "project", projectId, "visits"] as const,
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/visits`, { schema: siteVisitListSchema }),
  });
}

export function createVisit(projectId: string, input: VisitInput): Promise<SiteVisit> {
  const form = new FormData();
  form.set("visited_on", input.visited_on);
  form.set("participants", input.participants);
  form.set("findings", input.findings);
  for (const photo of input.photos) {
    form.append("photos", photo);
  }
  return apiUpload(`/portfolio/projects/${projectId}/visits`, { form, schema: siteVisitSchema });
}

export function visitPhotoUrl(id: string): string {
  return `${API_PREFIX}/portfolio/files/${id}`;
}
