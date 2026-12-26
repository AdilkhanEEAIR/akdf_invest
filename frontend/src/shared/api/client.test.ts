import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { ApiError } from "./api-error";
import { apiRequest } from "./client";

const healthSchema = z.object({ status: z.literal("ok") });
const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  return new Response(JSON.stringify(body), { ...init, headers });
}

async function captureError(promise: Promise<unknown>): Promise<ApiError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  document.documentElement.lang = "ky";
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
  document.documentElement.lang = "";
});

describe("apiRequest", () => {
  it("calls the prefixed path with client headers and returns parsed data", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "ok" }));

    await expect(apiRequest("/health", { schema: healthSchema })).resolves.toEqual({
      status: "ok",
    });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    const headers = new Headers(init?.headers);
    expect(url).toBe("/api/v1/health");
    expect(init?.method).toBe("GET");
    expect(init?.credentials).toBe("same-origin");
    expect(headers.get("X-Requested-With")).toBe("akdf-web");
    expect(headers.get("Accept-Language")).toBe("ky");
    expect(headers.has("Content-Type")).toBe(false);
  });

  it("sends a JSON body and the explicit locale", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "ok" }));

    await apiRequest("/items", {
      schema: healthSchema,
      method: "POST",
      body: { name: "A" },
      locale: "en",
    });

    const init = fetchMock.mock.calls[0]?.[1];
    const headers = new Headers(init?.headers);
    expect(init?.body).toBe('{"name":"A"}');
    expect(headers.get("Content-Type")).toBe("application/json");
    expect(headers.get("Accept-Language")).toBe("en");
  });

  it("turns the unified error body into ApiError", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        {
          error: {
            code: "validation.failed",
            message: "Данные запроса не прошли проверку",
            details: [{ field: "value", code: "int_parsing", message: "bad" }],
            request_id: "req-1",
          },
        },
        { status: 422 },
      ),
    );

    const error = await captureError(apiRequest("/items", { schema: healthSchema }));

    expect(error.status).toBe(422);
    expect(error.code).toBe("validation.failed");
    expect(error.message).toBe("Данные запроса не прошли проверку");
    expect(error.details).toEqual([{ field: "value", code: "int_parsing", message: "bad" }]);
    expect(error.requestId).toBe("req-1");
  });

  it("maps an error response in another format to http.error", async () => {
    fetchMock.mockResolvedValue(
      new Response("<html>Bad gateway</html>", {
        status: 502,
        statusText: "Bad Gateway",
        headers: { "X-Request-ID": "req-2" },
      }),
    );

    const error = await captureError(apiRequest("/health", { schema: healthSchema }));

    expect(error.status).toBe(502);
    expect(error.code).toBe("http.error");
    expect(error.requestId).toBe("req-2");
  });

  it("maps a failed network call to network.unavailable", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureError(apiRequest("/health", { schema: healthSchema }));

    expect(error.status).toBe(0);
    expect(error.code).toBe("network.unavailable");
  });

  it("rethrows an aborted request as is", async () => {
    const abort = new DOMException("Aborted", "AbortError");
    fetchMock.mockRejectedValue(abort);

    await expect(apiRequest("/health", { schema: healthSchema })).rejects.toBe(abort);
  });

  it("rejects a response that does not match the schema", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ status: "broken" }));

    const error = await captureError(apiRequest("/health", { schema: healthSchema }));

    expect(error.code).toBe("response.invalid");
  });

  it("accepts an empty 204 response", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(apiRequest("/items/1", { schema: z.undefined(), method: "DELETE" })).resolves.toBe(
      undefined,
    );
  });
});

describe("apiRequest session refresh", () => {
  const unauthenticated = () =>
    jsonResponse({ error: { code: "auth.unauthenticated", message: "x" } }, { status: 401 });

  it("refreshes the session once and repeats the request", async () => {
    fetchMock
      .mockResolvedValueOnce(unauthenticated())
      .mockResolvedValueOnce(jsonResponse({ user: "renewed" }))
      .mockResolvedValueOnce(jsonResponse({ status: "ok" }));

    await expect(apiRequest("/health", { schema: healthSchema })).resolves.toEqual({
      status: "ok",
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      "/api/v1/health",
      "/api/v1/auth/refresh",
      "/api/v1/health",
    ]);
  });

  it("reports the original 401 when the refresh fails", async () => {
    fetchMock.mockResolvedValueOnce(unauthenticated()).mockResolvedValueOnce(unauthenticated());

    const error = await captureError(apiRequest("/health", { schema: healthSchema }));

    expect(error.code).toBe("auth.unauthenticated");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("does not repeat a request that was refused for a wrong password or code", async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: { code: "auth.code_invalid", message: "x" } }, { status: 401 }),
    );

    const error = await captureError(
      apiRequest("/auth/second-step/codes", { schema: healthSchema }),
    );

    expect(error.code).toBe("auth.code_invalid");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("does not refresh for the sign-in request itself", async () => {
    fetchMock.mockResolvedValueOnce(unauthenticated());

    const error = await captureError(apiRequest("/auth/login", { schema: healthSchema }));

    expect(error.status).toBe(401);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
