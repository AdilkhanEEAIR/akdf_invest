import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { roleHomePath } from "../model/role-home";
import { fetchCurrentSession, loginRequest, logoutRequest } from "./session-api";

const fetchMock = vi.fn<typeof fetch>();

const user = {
  id: "u1",
  email: "owner@example.test",
  full_name: "Асель",
  role: "applicant",
  organization_id: "o1",
  locale: "ru",
  is_active: true,
};

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("session api", () => {
  it("returns the current session", async () => {
    fetchMock.mockResolvedValue(
      json({ user, organization: { id: "o1", legal_name: "ОсОО", inn: "01234567890123" } }),
    );

    const session = await fetchCurrentSession();

    expect(session?.user.role).toBe("applicant");
    expect(session?.organization?.inn).toBe("01234567890123");
  });

  it("returns null when nobody is signed in", async () => {
    fetchMock.mockResolvedValue(
      json({ error: { code: "auth.unauthenticated", message: "x" } }, 401),
    );

    await expect(fetchCurrentSession()).resolves.toBeNull();
  });

  it("rethrows other errors", async () => {
    fetchMock.mockResolvedValue(json({ error: { code: "internal.error", message: "x" } }, 500));

    await expect(fetchCurrentSession()).rejects.toMatchObject({ code: "internal.error" });
  });

  it("posts credentials to the login endpoint", async () => {
    fetchMock.mockResolvedValue(json({ user }));

    await loginRequest({ email: "owner@example.test", password: "secret-password" });

    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(url).toBe("/api/v1/auth/login");
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"email":"owner@example.test","password":"secret-password"}');
  });

  it("accepts an empty logout response", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));

    await expect(logoutRequest()).resolves.toBeUndefined();
  });
});

describe("roleHomePath", () => {
  it.each([
    ["applicant", "/applicant"],
    ["analyst", "/analyst/pipeline"],
    ["board", "/board/queue"],
    ["admin", "/admin/users"],
  ] as const)("sends %s to %s", (role, path) => {
    expect(roleHomePath(role)).toBe(path);
  });
});
