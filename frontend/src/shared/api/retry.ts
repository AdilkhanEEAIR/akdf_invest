import { isApiError } from "./api-error";

export const MAX_QUERY_RETRIES = 2;

export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= MAX_QUERY_RETRIES) {
    return false;
  }
  if (!isApiError(error)) {
    return false;
  }
  return error.code === "network.unavailable" || error.status >= 500;
}
