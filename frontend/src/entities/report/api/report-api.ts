import { useQuery } from "@tanstack/react-query";
import { API_PREFIX, apiRequest } from "@/shared/api";
import {
  reportListSchema,
  reportStartedSchema,
  type Report,
  type ReportKind,
} from "../model/schema";

export const REPORTS_REFRESH_MS = 2000;

export const reportKeys = {
  list: (applicationId: string) => ["reports", applicationId] as const,
};

export async function fetchReports(applicationId: string): Promise<Report[]> {
  return (await apiRequest(`/applications/${applicationId}/reports`, { schema: reportListSchema }))
    .items;
}

export async function requestReport(
  applicationId: string,
  kind: ReportKind,
  locale: string,
): Promise<string> {
  return (
    await apiRequest(`/applications/${applicationId}/reports`, {
      method: "POST",
      body: { kind, locale },
      schema: reportStartedSchema,
    })
  ).report_id;
}

export function reportDownloadUrl(reportId: string): string {
  return `${API_PREFIX}/reports/${reportId}/download`;
}

export function useReports(applicationId: string) {
  return useQuery({
    queryKey: reportKeys.list(applicationId),
    queryFn: () => fetchReports(applicationId),
    refetchInterval: (query) =>
      query.state.data?.some((report) => report.status === "pending") ? REPORTS_REFRESH_MS : false,
  });
}
