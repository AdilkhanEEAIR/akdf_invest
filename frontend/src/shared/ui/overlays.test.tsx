import messages from "@messages/ru.json";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./confirm-dialog";
import { ToastProvider, useToast } from "./toast";
import { UpdatedMark } from "./updated-mark";

function DialogHarness({ onConfirm }: { onConfirm: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Принять решение
      </button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title="Одобрить заявку?"
        description="Отменить решение нельзя."
        confirmLabel="Одобрить"
        cancelLabel="Вернуться"
        onConfirm={onConfirm}
      />
    </>
  );
}

describe("ConfirmDialog", () => {
  it("asks before the action and closes on cancel", async () => {
    const onConfirm = vi.fn();
    render(<DialogHarness onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole("button", { name: "Принять решение" }));
    expect(screen.getByRole("alertdialog", { name: "Одобрить заявку?" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Одобрить" }));
    expect(onConfirm).toHaveBeenCalledOnce();

    fireEvent.click(screen.getByRole("button", { name: "Вернуться" }));
    await waitFor(() => {
      expect(screen.queryByRole("alertdialog")).toBeNull();
    });
  });
});

function ToastButton() {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={() => {
        toast.show({ title: "Заявка отправлена" });
      }}
    >
      Отправить
    </button>
  );
}

describe("ToastProvider", () => {
  it("shows a polite notification and hides it after the timeout", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <ToastProvider durationMs={30}>
          <ToastButton />
        </ToastProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
    const region = screen.getByRole("region", { name: messages.shared.toast.region });
    expect(region.getAttribute("aria-live")).toBe("polite");
    expect(screen.getByText("Заявка отправлена")).toBeTruthy();

    expect(screen.getByRole("status").getAttribute("data-tone")).toBe("success");
    expect(screen.getByRole("status").querySelector("time")?.getAttribute("datetime")).toMatch(
      /^\d{4}-\d{2}-\d{2}T/,
    );

    await waitFor(() => {
      expect(screen.queryByText("Заявка отправлена")).toBeNull();
    });
  });

  it("keeps the notification while the pointer is on it", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <ToastProvider durationMs={30}>
          <ToastButton />
        </ToastProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
    fireEvent.pointerEnter(screen.getByRole("status"));
    await new Promise((resolve) => setTimeout(resolve, 80));
    expect(screen.getByText("Заявка отправлена")).toBeTruthy();

    fireEvent.pointerLeave(screen.getByRole("status"));
    await waitFor(() => {
      expect(screen.queryByText("Заявка отправлена")).toBeNull();
    });
  });

  it("closes from the cross button", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <ToastProvider>
          <ToastButton />
        </ToastProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Отправить" }));
    fireEvent.click(screen.getByRole("button", { name: messages.shared.toast.close }));

    await waitFor(() => {
      expect(screen.queryByText("Заявка отправлена")).toBeNull();
    });
  });
});

describe("UpdatedMark", () => {
  it("flashes only after the value changes", () => {
    const { rerender, container } = render(<UpdatedMark value="in_review">статус</UpdatedMark>);
    expect(container.querySelector("[data-updated]")).toBeNull();

    rerender(<UpdatedMark value="committee">статус</UpdatedMark>);
    expect(container.querySelector("[data-updated]")).not.toBeNull();
  });
});
