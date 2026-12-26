import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest, apiUpload } from "@/shared/api";
import { projectReportListSchema, projectReportSchema, type ProjectReport } from "../model/schema";

export interface ReportInput {
  revenue: string;
  net_profit: string;
  jobs: string;
  comment: string;
  file: File | null;
}

export function useProjectReports(projectId: string) {
  return useQuery({
    queryKey: ["portfolio", "project", projectId, "reports"] as const,
    queryFn: () =>
      apiRequest(`/portfolio/projects/${projectId}/reports`, { schema: projectReportListSchema }),
  });
}

export function submitReport(id: string, input: ReportInput): Promise<ProjectReport> {
  const form = new FormData();
  form.set("revenue", input.revenue);
  form.set("net_profit", input.net_profit);
  form.set("jobs", input.jobs);
  form.set("comment", input.comment);
  if (input.file) {
    form.set("file", input.file);
  }
  return apiUpload(`/portfolio/reports/${id}/submit`, { form, schema: projectReportSchema });
}

export function reviewReport(
  id: string,
  body: { accept: boolean; note: string | null },
): Promise<ProjectReport> {
  return apiRequest(`/portfolio/reports/${id}/review`, {
    method: "POST",
    body,
    schema: projectReportSchema,
  });
}

export function reportFileUrl(id: string): string {
  return `${API_PREFIX}/portfolio/files/${id}`;
}
