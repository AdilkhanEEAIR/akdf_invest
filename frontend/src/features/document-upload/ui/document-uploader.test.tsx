import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DocumentUploader } from "./document-uploader";

const fetchMock = vi.fn<typeof fetch>();
const uploaded: string[] = [];

const plan = {
  id: "d1",
  application_id: "a1",
  kind: "business_plan",
  original_filename: "План.pdf",
  mime_type: "application/pdf",
  size_bytes: 2_500_000,
  text_status: "failed",
  text_error: "no_text_layer",
  page_count: 3,
  created_at: "2026-12-12T10:00:00Z",
};

class FakeRequest {
  status = 0;
  statusText = "";
  responseText = "";
  withCredentials = false;
  upload = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private readonly headers = new Map<string, string>();
  open(method: string, path: string) {
    this.headers.set("request", `${method} ${path}`);
  }
  setRequestHeader(name: string, value: string) {
    this.headers.set(name, value);
  }
  getResponseHeader() {
    return null;
  }
  send(form: FormData) {
    const file = form.get("file");
    const kind = form.get("kind");
    uploaded.push(
      `${typeof kind === "string" ? kind : ""}:${file instanceof File ? file.name : ""}`,
    );
    this.status = 201;
    this.responseText = JSON.stringify({
      ...plan,
      id: "d2",
      kind: "charter",
      text_status: "pending",
    });
    this.onload?.();
  }
}

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
  fetchMock.mockImplementation((input, init) =>
    Promise.resolve(
      init?.method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json({ items: urlOf(input).includes("documents") ? [plan] : [] }),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  uploaded.length = 0;
  vi.unstubAllGlobals();
});

function renderUploader() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <DocumentUploader applicationId="a1" requiredKinds={["business_plan"]} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("DocumentUploader", () => {
  it("lists the uploaded plan with its text status and hides a full slot", async () => {
    renderUploader();

    const planSlot = await screen.findByRole("region", { name: /Бизнес-план/ });
    expect(within(planSlot).getByText("*")).toBeTruthy();
    expect(within(planSlot).getByRole("link", { name: "План.pdf" }).getAttribute("href")).toBe(
      "/api/v1/documents/d1/download",
    );
    expect(within(planSlot).getByText("Нет текстового слоя")).toBeTruthy();
    expect(within(planSlot).getByText(/2,4 MB/)).toBeTruthy();
    expect(within(planSlot).queryByLabelText(/Выбрать файл/)).toBeNull();
  });

  it("uploads a file of the chosen kind and deletes one", async () => {
    renderUploader();
    const charter = await screen.findByLabelText("Выбрать файл: Устав");

    fireEvent.change(charter, {
      target: { files: [new File(["%PDF-1.4"], "Устав.pdf", { type: "application/pdf" })] },
    });
    fireEvent.click(screen.getByRole("button", { name: "Удалить" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Удалить" }),
    );

    await waitFor(() => {
      expect(uploaded).toEqual(["charter:Устав.pdf"]);
    });
    await waitFor(() => {
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) => urlOf(input).endsWith("/documents/d1") && init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });

  it("uploads a file dropped onto the zone", async () => {
    renderUploader();
    const charter = await screen.findByLabelText("Выбрать файл: Устав");
    const zone = charter.parentElement;
    if (!zone) {
      throw new Error("zone not found");
    }

    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone.getAttribute("data-dragging")).toBe("true");
    fireEvent.drop(zone, {
      dataTransfer: {
        files: [new File(["%PDF-1.4"], "Устав.pdf", { type: "application/pdf" })],
      },
    });

    await waitFor(() => {
      expect(uploaded).toEqual(["charter:Устав.pdf"]);
    });
    expect(zone.getAttribute("data-dragging")).toBeNull();
  });
});
