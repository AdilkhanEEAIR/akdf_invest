import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { DocumentItem } from "@/entities/document";
import { DocumentChecklist } from "./document-checklist";

const fetchMock = vi.fn<typeof fetch>();
const uploaded: string[] = [];
let rejectUpload = false;

function version(id: string, number: number): DocumentItem["versions"][number] {
  return {
    id,
    application_id: "a1",
    kind: "business_plan",
    original_filename: `План ${String(number)}.pdf`,
    mime_type: "application/pdf",
    size_bytes: 2_500_000,
    text_status: "failed",
    text_error: "no_text_layer",
    page_count: 3,
    created_at: "2026-12-12T10:00:00Z",
    version_no: number,
  };
}

function item(
  code: string,
  name: string,
  requiredFor: DocumentItem["requirement"]["required_for"],
  extra: Partial<DocumentItem> = {},
): DocumentItem {
  return {
    id: `item-${code}`,
    requirement: {
      code,
      group_code: "legal",
      name,
      hint: null,
      required_for: requiredFor,
      extensions: ["pdf"],
      kind: code === "business_plan" ? "business_plan" : "charter",
    },
    status: "requested",
    note: null,
    reviewed_at: null,
    versions: [],
    ...extra,
  };
}

const items = [
  item("business_plan", "Бизнес-план", "submission", {
    status: "returned",
    note: "Нет раздела о рынке",
    versions: [version("d2", 2), version("d1", 1)],
  }),
  item("charter", "Устав", "committee"),
  item("land", "Права на участок", "optional"),
  item("full", "Выписки", "optional", {
    status: "received",
    versions: [5, 4, 3, 2, 1].map((number) => version(`f${String(number)}`, number)),
  }),
];

class FakeRequest {
  status = 0;
  statusText = "";
  responseText = "";
  withCredentials = false;
  upload = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  open = vi.fn();
  setRequestHeader = vi.fn();
  getResponseHeader() {
    return null;
  }
  send(form: FormData) {
    const file = form.get("file");
    const target = form.get("item_id");
    uploaded.push(
      `${typeof target === "string" ? target : ""}:${file instanceof File ? file.name : ""}`,
    );
    this.status = rejectUpload ? 415 : 201;
    this.responseText = JSON.stringify(
      rejectUpload
        ? { error: { code: "document.type_not_allowed", message: "Этот тип файла не принимается" } }
        : version("d9", 1),
    );
    this.onload?.();
  }
}

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("XMLHttpRequest", FakeRequest);
  fetchMock.mockImplementation((_, init) =>
    Promise.resolve(
      init?.method === "DELETE"
        ? new Response(null, { status: 204 })
        : Response.json({ items, ready: { accepted: 0, required: 2 } }),
    ),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  uploaded.length = 0;
  rejectUpload = false;
  vi.unstubAllGlobals();
});

function renderChecklist(editable = true) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <DocumentChecklist applicationId="a1" editable={editable} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

const charterFile = () => new File(["%PDF-1.4"], "Устав.pdf", { type: "application/pdf" });

describe("DocumentChecklist", () => {
  it("groups items and puts the remark next to the item", async () => {
    renderChecklist();

    const now = await screen.findByRole("region", { name: "Обязательно для подачи" });
    const plan = within(now).getByRole("article", { name: "Бизнес-план" });
    expect(within(plan).getByText("Что исправить: Нет раздела о рынке")).toBeTruthy();
    expect(within(plan).getByText("Загрузить новую версию")).toBeTruthy();
    expect(within(plan).getByText(/версия 2/)).toBeTruthy();
    expect(within(plan).getAllByText("Нет текстового слоя").length).toBe(2);
    const later = screen.getByRole("region", { name: "Понадобится к комитету" });
    expect(within(later).getByRole("article", { name: "Устав" })).toBeTruthy();
    const full = screen.getByRole("article", { name: "Выписки" });
    expect(within(full).getByText(/Загружено 5 версий/)).toBeTruthy();
    expect(within(full).queryByLabelText(/Выбрать файл/)).toBeNull();
  });

  it("puts what is missing first and folds what is accepted", async () => {
    const list = [
      item("model", "Финансовая модель", "submission", { status: "received" }),
      item("business_plan", "Бизнес-план", "submission", { status: "returned", note: "Нет цен" }),
      item("charter", "Устав", "committee", { status: "accepted" }),
    ];
    fetchMock.mockImplementation(() =>
      Promise.resolve(Response.json({ items: list, ready: { accepted: 1, required: 3 } })),
    );
    renderChecklist();

    const submission = await screen.findByRole("region", { name: "Обязательно для подачи" });
    expect(
      within(submission)
        .getAllByRole("heading", { level: 4 })
        .map((heading) => heading.textContent),
    ).toEqual(["Бизнес-план", "Финансовая модель"]);
    expect(screen.queryByRole("region", { name: "Понадобится к комитету" })).toBeNull();
    const fold = screen.getByText("Принято 1").closest("details");
    expect(fold?.open).toBe(false);
    expect(fold?.textContent).toContain("Устав");
  });

  it("uploads into the item and deletes a version", async () => {
    renderChecklist();

    fireEvent.change(await screen.findByLabelText("Выбрать файл: Устав"), {
      target: { files: [charterFile()] },
    });
    const plan = screen.getByRole("article", { name: "Бизнес-план" });
    const [first] = within(plan).getAllByRole("button", { name: "Удалить" });
    if (!first) {
      throw new Error("delete button is expected");
    }
    fireEvent.click(first);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Удалить" }),
    );

    await waitFor(() => {
      expect(uploaded).toEqual(["item-charter:Устав.pdf"]);
      expect(
        fetchMock.mock.calls.some(
          ([input, init]) => urlOf(input).endsWith("/documents/d2") && init?.method === "DELETE",
        ),
      ).toBe(true);
    });
  });

  it("uploads a dropped file", async () => {
    renderChecklist();
    const zone = (await screen.findByLabelText("Выбрать файл: Устав")).parentElement;
    if (!zone) {
      throw new Error("zone not found");
    }

    fireEvent.dragOver(zone, { dataTransfer: { files: [] } });
    expect(zone.getAttribute("data-dragging")).toBe("true");
    fireEvent.drop(zone, { dataTransfer: { files: [charterFile()] } });

    await waitFor(() => {
      expect(uploaded).toEqual(["item-charter:Устав.pdf"]);
    });
    expect(zone.getAttribute("data-dragging")).toBeNull();
  });

  it("shows a rejected file next to its item", async () => {
    rejectUpload = true;
    renderChecklist();

    fireEvent.change(await screen.findByLabelText("Выбрать файл: Устав"), {
      target: { files: [charterFile()] },
    });

    const charter = screen.getByRole("article", { name: "Устав" });
    expect((await within(charter).findByRole("alert")).textContent).toBe(
      "Этот тип файла не принимается",
    );
  });

  it("only shows files when the application is locked", async () => {
    renderChecklist(false);

    expect(await screen.findByRole("article", { name: "Бизнес-план" })).toBeTruthy();
    expect(screen.queryByText(/Можно загрузить сейчас/)).toBeNull();
    expect(screen.getByText(/Загрузка откроется, когда аналитик/)).toBeTruthy();
    expect(screen.queryByLabelText(/Выбрать файл/)).toBeNull();
    expect(screen.queryByRole("button", { name: "Удалить" })).toBeNull();
    expect(screen.queryByRole("article", { name: "Права на участок" })).toBeNull();
  });
});
