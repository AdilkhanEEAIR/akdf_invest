import messages from "@messages/ru.json";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { ConfirmButton } from "./confirm-button";

function renderButton(onConfirm: () => void) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <ConfirmButton
        tone="danger"
        title="Удалить «план.pdf»?"
        description="Файл удалится без восстановления."
        confirmLabel="Удалить"
        onConfirm={onConfirm}
      >
        Удалить файл
      </ConfirmButton>
    </NextIntlClientProvider>,
  );
}

describe("ConfirmButton", () => {
  it("asks first and does nothing on cancel", async () => {
    const onConfirm = vi.fn();
    renderButton(onConfirm);

    fireEvent.click(screen.getByRole("button", { name: "Удалить файл" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Удалить «план.pdf»?" });
    expect(within(dialog).getByText("Файл удалится без восстановления.")).toBeTruthy();
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Отмена" }));
    fireEvent.click(within(dialog).getByRole("button", { name: "Отмена" }));

    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("runs the action after the same verb is pressed", async () => {
    const onConfirm = vi.fn();
    renderButton(onConfirm);

    fireEvent.click(screen.getByRole("button", { name: "Удалить файл" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Удалить" }),
    );

    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
