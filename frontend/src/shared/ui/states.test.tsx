import messages from "@messages/ru.json";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { ApiError } from "@/shared/api";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { ForbiddenState } from "./forbidden-state";
import { LoadingState } from "./loading-state";

function renderInRussian(ui: ReactNode) {
  return render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      {ui}
    </NextIntlClientProvider>,
  );
}

describe("LoadingState", () => {
  it("announces loading and draws skeleton rows", () => {
    const { container } = renderInRussian(<LoadingState rows={4} />);

    expect(screen.getByRole("status").getAttribute("aria-busy")).toBe("true");
    expect(screen.getByText("Загрузка")).toBeTruthy();
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(4);
  });
});

describe("EmptyState", () => {
  it("shows the title, the description and the action", () => {
    renderInRussian(
      <EmptyState
        title="Заявок пока нет"
        description="Создайте первую заявку"
        action={<button type="button">Новая заявка</button>}
      />,
    );

    expect(screen.getByText("Заявок пока нет")).toBeTruthy();
    expect(screen.getByText("Создайте первую заявку")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Новая заявка" })).toBeTruthy();
  });
});

describe("ErrorState", () => {
  it("translates a known error code and shows the request id", () => {
    const error = new ApiError({
      status: 503,
      code: "network.unavailable",
      message: "Network unavailable",
      requestId: "0f6c1c5e",
    });

    renderInRussian(<ErrorState error={error} />);

    expect(screen.getByRole("alert").textContent).toContain(
      "Нет связи с сервером. Проверьте подключение",
    );
    expect(screen.getByText("Идентификатор запроса: 0f6c1c5e")).toBeTruthy();
    expect(screen.getByRole("alert").textContent).toContain("Код ошибки 503");
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("falls back to the server message for an unknown code", () => {
    const error = new ApiError({
      status: 409,
      code: "application.invalid_transition",
      message: "Переход недопустим",
    });

    renderInRussian(<ErrorState error={error} />);

    expect(screen.getByText("Переход недопустим")).toBeTruthy();
  });

  it("uses a generic message for errors that are not ApiError", () => {
    renderInRussian(<ErrorState error={new Error("render failed")} />);

    expect(screen.getByText("Что-то пошло не так")).toBeTruthy();
    expect(screen.getByText("!")).toBeTruthy();
    expect(screen.queryByText("render failed")).toBeNull();
  });

  it("calls onRetry when the retry button is pressed", () => {
    const onRetry = vi.fn();

    renderInRussian(<ErrorState error={new Error("x")} onRetry={onRetry} />);
    fireEvent.click(screen.getByRole("button", { name: "Повторить" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });
});

describe("ForbiddenState", () => {
  it("explains the missing access and renders the action", () => {
    renderInRussian(<ForbiddenState action={<button type="button">В кабинет</button>} />);

    expect(screen.getByRole("heading", { name: "Нет доступа" })).toBeTruthy();
    expect(screen.getByText("403")).toBeTruthy();
    expect(screen.getByRole("button", { name: "В кабинет" })).toBeTruthy();
  });
});
