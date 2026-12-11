import { describe, expect, it } from "vitest";
import { ApiError } from "./api-error";
import { shouldRetryQuery } from "./retry";

function apiError(status: number, code: string): ApiError {
  return new ApiError({ status, code, message: code });
}

describe("shouldRetryQuery", () => {
  it.each([
    [0, apiError(0, "network.unavailable"), true],
    [1, apiError(503, "http.error"), true],
    [0, apiError(500, "internal.error"), true],
    [2, apiError(500, "internal.error"), false],
    [0, apiError(404, "resource.not_found"), false],
    [0, apiError(422, "validation.failed"), false],
    [0, new Error("render failed"), false],
  ])("after %i failures with %o returns %s", (failureCount, error, expected) => {
    expect(shouldRetryQuery(failureCount, error)).toBe(expected);
  });
});
