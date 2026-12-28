import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { lastActivity, markActivity, SESSION_IDLE_MS, sessionKeys } from "@/entities/session";
import { ToastProvider } from "@/shared/ui";
import { IDLE_WARNING_MS } from "../model/use-idle";
import { IdleLogout } from "./idle-logout";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();
let path = "/ru/analyst/tasks";

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => path,
  useRouter: () => ({
    push: vi.fn(),
    replace,
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function renderWatch() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(sessionKeys.current(), {
    user: {
      id: "u1",
      email: "analyst@example.test",
      full_name: "Асель",
      role: "analyst",
      organization_id: null,
      locale: "ru",
      is_active: true,
    },
  });
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <IdleLogout />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return client;
}

async function pass(ms: number) {
  await act(() => vi.advanceTimersByTimeAsync(ms));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockImplementation(() => Promise.resolve(new Response(null, { status: 204 })));
  path = "/ru/analyst/tasks";
  markActivity();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
  replace.mockReset();
});

describe("IdleLogout", () => {
  it("asks a minute before the end and leaves after an idle hour", async () => {
    const client = renderWatch();

    await pass(SESSION_IDLE_MS - IDLE_WARNING_MS - 15_000);
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await pass(15_000);
    expect(screen.getByRole("alertdialog", { name: "Вы ещё здесь?" })).toBeTruthy();
    await pass(IDLE_WARNING_MS);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(client.getQueryData(sessionKeys.current())).toBeNull();
    expect(replace).toHaveBeenCalledWith("/ru/login?next=%2Fanalyst%2Ftasks&reason=idle");
  });

  it("counts any key or click as work", async () => {
    renderWatch();

    await pass(SESSION_IDLE_MS / 2);
    fireEvent.keyDown(document.body, { key: "a" });
    await pass(SESSION_IDLE_MS / 2 + IDLE_WARNING_MS);

    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(replace).not.toHaveBeenCalled();
  });

  it("stays when the person answers the question", async () => {
    renderWatch();

    await pass(SESSION_IDLE_MS - IDLE_WARNING_MS);
    fireEvent.click(screen.getByRole("button", { name: "Остаться" }));
    await pass(IDLE_WARNING_MS * 2);

    expect(Date.now() - lastActivity()).toBe(IDLE_WARNING_MS * 2);
    expect(replace).not.toHaveBeenCalled();
  });

  it("ends a session that was left before the page opened", async () => {
    markActivity(Date.now() - SESSION_IDLE_MS);
    renderWatch();
    fireEvent.pointerDown(document.body);
    await pass(0);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(replace).toHaveBeenCalledTimes(1);
  });

  it("stays on a public page and says what happened", async () => {
    path = "/ru";
    renderWatch();

    await pass(SESSION_IDLE_MS + 15_000);

    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole("status").textContent).toContain("Час не было действий");
  });
});
