import messages from "@messages/ru.json";
import { cleanup, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it } from "vitest";
import type { Document } from "../model/schema";
import { DocumentList } from "./document-list";

const file: Document = {
  id: "d1",
  application_id: "a1",
  kind: "charter",
  original_filename: "charter.pdf",
  mime_type: "application/pdf",
  size_bytes: 2048,
  text_status: "extracted",
  text_error: null,
  page_count: 1,
  created_at: "2026-12-02T09:00:00Z",
};

function show(change: Partial<Document>) {
  cleanup();
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <DocumentList documents={[{ ...file, ...change }]} />
    </NextIntlClientProvider>,
  );
}

describe("ScanMark", () => {
  it("keeps the link for files that may be opened", () => {
    for (const status of [undefined, "off", "clean"] as const) {
      show(status ? { scan_status: status } : {});
      expect(screen.getByRole("link", { name: "charter.pdf" })).toBeTruthy();
    }
  });

  it("removes the link and says why the file is closed", () => {
    for (const [status, text] of [
      ["pending", "Проверяется"],
      ["failed", "Не проверен"],
      ["infected", "Найден вирус"],
    ] as const) {
      show({ scan_status: status });
      expect(screen.queryByRole("link")).toBeNull();
      expect(screen.getByText("charter.pdf")).toBeTruthy();
      expect(screen.getByText(text)).toBeTruthy();
    }
  });
});
