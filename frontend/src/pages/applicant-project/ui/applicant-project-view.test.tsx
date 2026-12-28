import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApplicantProjectView } from "./applicant-project-view";

const fetchMock = vi.fn<typeof fetch>();
const upload = vi.hoisted(() => vi.fn());

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiUpload: upload,
}));

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/applicant/projects/p1",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
}));

const obligation = {
  id: "o1",
  project_id: "p1",
  title: "Заключить договор залога",
  kind: "before_funding",
  period: null,
  due_on: "2026-12-01",
  status: "open",
  overdue: true,
  comment: null,
  note: "Нет подписи банка",
  file: null,
  submitted_on: null,
  closed_on: null,
  checked_by: null,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  upload.mockResolvedValue({ ...obligation, status: "submitted" });
  fetchMock.mockImplementation((input) => {
    const url = input instanceof Request ? input.url : input.toString();
    return Promise.resolve(
      Response.json({
        items: url.endsWith("/obligations")
          ? [obligation]
          : [
              {
                id: "p1",
                application_id: "a1",
                title: "Цех упаковки",
                status: "active",
                invested_amount: 400000,
                fund_share_percent: 40,
                investment_date: "2026-10-01",
                planned_exit_date: "2031-10-01",
                open_obligations: 1,
                overdue_obligations: 1,
                waiting_reports: 0,
                overdue_reports: 0,
              },
            ],
      }),
    );
  });
});

afterEach(() => {
  fetchMock.mockReset();
  upload.mockReset();
  vi.unstubAllGlobals();
});

function renderView(projectId = "p1") {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ApplicantProjectView projectId={projectId} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ApplicantProjectView", () => {
  it("sends a proof for an overdue obligation", async () => {
    renderView();

    expect(await screen.findByText("Ждут вашего ответа: 1, просрочено: 1")).toBeTruthy();
    fireEvent.click(
      await screen.findByRole("button", {
        name: "Отправить подтверждение: Заключить договор залога",
      }),
    );
    const dialog = within(await screen.findByRole("dialog"));
    expect(dialog.getByText("Фонд вернул подтверждение: Нет подписи банка")).toBeTruthy();
    fireEvent.click(dialog.getByRole("button", { name: "Отправить" }));
    expect(dialog.getByText("Приложите файл")).toBeTruthy();
    const file = new File(["%PDF-"], "zalog.pdf", { type: "application/pdf" });
    fireEvent.change(dialog.getByLabelText("Файл"), { target: { files: [file] } });
    fireEvent.click(dialog.getByRole("button", { name: "Отправить" }));
    await waitFor(() => {
      expect(upload.mock.calls[0]?.[0]).toBe("/portfolio/obligations/o1/submit");
    });
  });

  it("does not open a foreign project", async () => {
    renderView("p2");
    expect(await screen.findByText("Проект не найден")).toBeTruthy();
  });
});
