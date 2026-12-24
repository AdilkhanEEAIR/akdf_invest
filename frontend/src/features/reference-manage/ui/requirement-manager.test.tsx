import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Requirement } from "@/entities/document";
import { RequirementManager } from "./requirement-manager";

const fetchMock = vi.fn<typeof fetch>();
const sent: { method: string; url: string; body: unknown }[] = [];
let rejectFormats = false;

const charter: Requirement = {
  id: "r1",
  code: "charter",
  group_code: "legal",
  name_ru: "Устав",
  name_ky: "Устав",
  name_en: "Charter",
  hint_ru: null,
  hint_ky: null,
  hint_en: null,
  kind: "charter",
  required_for: "committee",
  extensions: ["pdf"],
  position: 9,
  is_active: true,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation((input, init) => {
    sent.push({
      method: init?.method ?? "GET",
      url: input instanceof Request ? input.url : input.toString(),
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    });
    return Promise.resolve(
      rejectFormats
        ? Response.json(
            {
              error: {
                code: "validation.failed",
                message: "Проверьте поля",
                details: [{ field: "extensions", code: "not_allowed", message: "not_allowed" }],
              },
            },
            { status: 422 },
          )
        : Response.json(charter),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  sent.length = 0;
  rejectFormats = false;
  vi.unstubAllGlobals();
});

function renderManager() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <RequirementManager requirements={[charter]} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("RequirementManager", () => {
  it("changes when a document is needed and never sends the code", async () => {
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: "Изменить требование «Устав»" }));
    await screen.findByRole("dialog", { name: "Требование к документу" });
    fireEvent.change(
      screen.getByLabelText("Когда нужен", { selector: "#requirement-r1-required" }),
      {
        target: { value: "submission" },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(sent[0]?.method).toBe("PATCH");
    });
    expect(sent[0]?.url).toBe("/api/v1/admin/references/document-requirements/r1");
    expect(sent[0]?.body).toMatchObject({ required_for: "submission", extensions: ["pdf"] });
    expect(sent[0]?.body).not.toHaveProperty("code");
  });

  it("asks before turning a requirement off", async () => {
    renderManager();

    fireEvent.click(screen.getByRole("switch", { name: "Действует: Устав" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Отключить требование «Устав»?",
    });
    expect(sent.length).toBe(0);
    fireEvent.click(within(dialog).getByRole("button", { name: "Отключить" }));

    await waitFor(() => {
      expect(sent[0]?.body).toEqual({ is_active: false });
    });
  });

  it("adds a requirement at the end of the list", async () => {
    renderManager();

    const fill = (selector: string, value: string) => {
      const field = document.querySelector(selector);
      if (!field) {
        throw new Error(`${selector} not found`);
      }
      fireEvent.change(field, { target: { value } });
    };
    fireEvent.click(screen.getByRole("button", { name: "Новое требование" }));
    await screen.findByRole("dialog", { name: "Новое требование" });
    fill("#requirement-new-code", "environment_permit");
    fill("#requirement-new-name-ru", "Экологическое заключение");
    fill("#requirement-new-name-ky", "Экологиялык корутунду");
    fill("#requirement-new-name-en", "Environmental clearance");
    fireEvent.click(screen.getByRole("button", { name: "Добавить требование" }));

    await waitFor(() => {
      expect(sent[0]?.method).toBe("POST");
    });
    expect(sent[0]?.body).toMatchObject({
      code: "environment_permit",
      kind: "other",
      required_for: "optional",
      position: 10,
    });
  });

  it("explains which kinds accept only PDF", async () => {
    rejectFormats = true;
    renderManager();

    fireEvent.click(screen.getByRole("button", { name: "Изменить требование «Устав»" }));
    fireEvent.click(await screen.findByRole("button", { name: "Сохранить" }));

    expect((await screen.findByRole("alert")).textContent).toContain("принимаются только в PDF");
  });
});
