import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { apiUpload } from "./client";

interface Reply {
  status: number;
  body: string;
}

let replies: Reply[] = [];
const sent: string[] = [];

class FakeRequest {
  status = 0;
  statusText = "";
  responseText = "";
  withCredentials = false;
  upload: { onprogress: ((event: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private path = "";
  private readonly headers = new Map<string, string>();

  open(_method: string, path: string) {
    this.path = path;
  }

  setRequestHeader(name: string, value: string) {
    this.headers.set(name.toLowerCase(), value);
  }

  getResponseHeader() {
    return null;
  }

  send() {
    sent.push(`${this.path} ${this.headers.get("x-requested-with") ?? ""}`);
    this.upload.onprogress?.({ lengthComputable: true, loaded: 5, total: 10 } as ProgressEvent);
    const reply = replies.shift() ?? { status: 500, body: "" };
    this.status = reply.status;
    this.responseText = reply.body;
    this.onload?.();
  }
}

beforeEach(() => {
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(new Response(null, { status: 204 }))),
  );
});

afterEach(() => {
  replies = [];
  sent.length = 0;
  vi.unstubAllGlobals();
});

describe("apiUpload", () => {
  it("reports progress and parses the response", async () => {
    replies = [{ status: 201, body: JSON.stringify({ id: "d1" }) }];
    const progress: number[] = [];

    const result = await apiUpload("/applications/a1/documents", {
      schema: z.object({ id: z.string() }),
      form: new FormData(),
      onProgress: (fraction) => progress.push(fraction),
    });

    expect(result).toEqual({ id: "d1" });
    expect(progress).toEqual([0.5]);
    expect(sent).toEqual(["/api/v1/applications/a1/documents akdf-web"]);
  });

  it("turns the error body into an ApiError and retries once after a refresh", async () => {
    replies = [
      { status: 401, body: "" },
      {
        status: 415,
        body: JSON.stringify({
          error: { code: "document.type_not_allowed", message: "Тип не принимается", details: [] },
        }),
      },
    ];

    await expect(
      apiUpload("/applications/a1/documents", { schema: z.unknown(), form: new FormData() }),
    ).rejects.toMatchObject({ status: 415, code: "document.type_not_allowed" });
    expect(sent).toHaveLength(2);
  });
});
