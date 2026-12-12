import { useQuery } from "@tanstack/react-query";
import { apiRequest } from "@/shared/api";
import { isFinished, jobSchema, type Job } from "../model/schema";

export const JOB_REFRESH_MS = 2000;

export const jobKeys = {
  detail: (jobId: string) => ["jobs", jobId] as const,
};

export function fetchJob(jobId: string): Promise<Job> {
  return apiRequest(`/jobs/${jobId}`, { schema: jobSchema });
}

export function useJob(jobId: string | null) {
  return useQuery({
    queryKey: jobKeys.detail(jobId ?? ""),
    queryFn: () => fetchJob(jobId ?? ""),
    enabled: jobId !== null,
    refetchInterval: (query) => (isFinished(query.state.data) ? false : JOB_REFRESH_MS),
  });
}
