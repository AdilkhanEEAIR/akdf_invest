import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "@/shared/ui";
import { CommentForm } from "./comment-form";

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  fetchMock.mockResolvedValue(
    Response.json({
      id: "c1",
      author_id: "u1",
      author_name: "Аналитик",
      body: "Проверить договоры",
      created_at: "2026-12-13T10:00:00Z",
    }),
  );
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("CommentForm", () => {
  it("shows a toast after the comment is saved", async () => {
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <CommentForm applicationId="a1" />
          </ToastProvider>
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    fireEvent.change(screen.getByLabelText(messages.features["comment-add"].label), {
      target: { value: "Проверить договоры" },
    });
    fireEvent.click(screen.getByRole("button", { name: messages.features["comment-add"].submit }));

    const region = screen.getByRole("region", { name: messages.shared.toast.region });
    expect(await screen.findByText(messages.shared.toast.commentAdded)).toBeTruthy();
    expect(region.textContent).toContain(messages.shared.toast.commentAdded);
  });
});
