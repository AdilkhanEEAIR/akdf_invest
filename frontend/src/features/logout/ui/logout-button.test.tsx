import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { LogoutButton } from "./logout-button";

const replace = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/analyst/pipeline",
  useRouter: () => ({
    push: vi.fn(),
    replace,
    prefetch: vi.fn(),
    back: vi.fn(),
    forward: vi.fn(),
    refresh: vi.fn(),
  }),
}));

function renderButton() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <LogoutButton />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  replace.mockReset();
  vi.unstubAllGlobals();
});

describe("LogoutButton", () => {
  it("tells the user they signed out and opens the sign-in page", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Выйти" }));

    const toast = await screen.findByRole("status");
    expect(toast.textContent).toContain("Вы вышли из кабинета");
    expect(toast.textContent).toContain("Чтобы продолжить работу, войдите снова.");
    expect(toast.getAttribute("data-tone")).toBe("info");
    expect(replace).toHaveBeenCalledWith("/ru/login");
  });

  it("still signs out on this device when the server does not answer", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    renderButton();

    fireEvent.click(screen.getByRole("button", { name: "Выйти" }));

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Вы вышли на этом устройстве");
    expect(alert.getAttribute("data-tone")).toBe("danger");
    expect(replace).toHaveBeenCalledWith("/ru/login");
  });
});
