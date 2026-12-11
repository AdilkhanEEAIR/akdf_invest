import type { z } from "zod";
import { ApiError, apiErrorBodySchema } from "./api-error";

export const API_PREFIX = "/api/v1";
export const CLIENT_HEADER_VALUE = "akdf-web";
const REQUEST_ID_HEADER = "X-Request-ID";

type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export interface ApiRequestOptions<T> {
  schema: z.ZodType<T>;
  method?: HttpMethod;
  body?: unknown;
  locale?: string;
  signal?: AbortSignal;
}

function resolveLocale(locale: string | undefined): string | undefined {
  if (locale) {
    return locale;
  }
  if (typeof document !== "undefined" && document.documentElement.lang) {
    return document.documentElement.lang;
  }
  return undefined;
}

function buildHeaders(locale: string | undefined, hasBody: boolean): Headers {
  const headers = new Headers({
    Accept: "application/json",
    "X-Requested-With": CLIENT_HEADER_VALUE,
  });
  const resolvedLocale = resolveLocale(locale);
  if (resolvedLocale) {
    headers.set("Accept-Language", resolvedLocale);
  }
  if (hasBody) {
    headers.set("Content-Type", "application/json");
  }
  return headers;
}

async function readJson(response: Response): Promise<unknown> {
  const text = await response.text();
  if (!text) {
    return undefined;
  }
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return undefined;
  }
}

async function toApiError(response: Response): Promise<ApiError> {
  const parsed = apiErrorBodySchema.safeParse(await readJson(response));
  const headerRequestId = response.headers.get(REQUEST_ID_HEADER);

  if (!parsed.success) {
    return new ApiError({
      status: response.status,
      code: "http.error",
      message: response.statusText || `HTTP ${String(response.status)}`,
      requestId: headerRequestId,
    });
  }

  const { code, message, details, request_id: requestId } = parsed.data.error;
  return new ApiError({
    status: response.status,
    code,
    message,
    details: details ?? [],
    requestId: requestId ?? headerRequestId,
  });
}

const PATHS_WITHOUT_REFRESH = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
]);

let refreshInFlight: Promise<boolean> | null = null;

function refreshSession(): Promise<boolean> {
  refreshInFlight ??= fetch(`${API_PREFIX}/auth/refresh`, {
    method: "POST",
    headers: buildHeaders(undefined, false),
    credentials: "same-origin",
  })
    .then((response) => response.ok)
    .catch(() => false)
    .finally(() => {
      refreshInFlight = null;
    });
  return refreshInFlight;
}

async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(`${API_PREFIX}${path}`, init);
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw error;
    }
    throw new ApiError({ status: 0, code: "network.unavailable", message: "Network unavailable" });
  }
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions<T>): Promise<T> {
  const { schema, method = "GET", body, locale, signal } = options;
  const hasBody = body !== undefined;
  const init: RequestInit = {
    method,
    headers: buildHeaders(locale, hasBody),
    body: hasBody ? JSON.stringify(body) : null,
    credentials: "same-origin",
    signal: signal ?? null,
  };

  let response = await send(path, init);
  if (response.status === 401 && !PATHS_WITHOUT_REFRESH.has(path) && (await refreshSession())) {
    response = await send(path, init);
  }

  if (!response.ok) {
    throw await toApiError(response);
  }

  const parsed = schema.safeParse(response.status === 204 ? undefined : await readJson(response));
  if (!parsed.success) {
    throw new ApiError({
      status: response.status,
      code: "response.invalid",
      message: parsed.error.message,
      requestId: response.headers.get(REQUEST_ID_HEADER),
    });
  }
  return parsed.data;
}
