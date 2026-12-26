import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ManagedUser } from "@/entities/user";
import { ToastProvider } from "@/shared/ui";
import { UserActions } from "./user-actions";

const fetchMock = vi.fn<typeof fetch>();
const user: ManagedUser = {
  id: "u2",
  email: "u2@example.test",
  full_name: "Аналитик Один",
  role: "analyst",
  organization_id: null,
  locale: "ru",
  is_active: true,
  second_step: true,
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function openMenu(managed: ManagedUser) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <UserActions user={managed} isSelf={false} />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  fireEvent.keyDown(screen.getByRole("button", { name: "Действия: Аналитик Один" }), {
    key: "Enter",
  });
}

describe("UserActions", () => {
  it("resets the second step after a confirmation", async () => {
    openMenu(user);

    fireEvent.click(await screen.findByRole("menuitem", { name: "Сбросить второй шаг" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(fetchMock).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole("button", { name: "Сбросить" }));

    await waitFor(() => {
      expect(fetchMock.mock.calls[0]?.[0]).toBe("/api/v1/admin/users/u2/second-step/reset");
    });
  });

  it("does not offer the reset to a person without the second step", async () => {
    openMenu({ ...user, second_step: false });

    expect(await screen.findByRole("menuitem", { name: "Заблокировать" })).toBeTruthy();
    expect(screen.queryByRole("menuitem", { name: "Сбросить второй шаг" })).toBeNull();
  });
});
