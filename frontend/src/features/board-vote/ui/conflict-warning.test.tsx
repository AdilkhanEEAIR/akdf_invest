import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConflictWarning } from "./conflict-warning";

const fetchMock = vi.fn<typeof fetch>();
const member = {
  participant_name: "Исаков Бакыт",
  relations: [{ relation: "founder", detail: "70%" }],
  member_name: "Бакыт Исаков",
};

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

function show(members: unknown[], onRecuse = vi.fn()) {
  fetchMock.mockImplementation(() =>
    Promise.resolve(Response.json({ can_edit: false, items: [], manual: [], members })),
  );
  return render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ConflictWarning applicationId="a1" recused={false} onRecuse={onRecuse} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("ConflictWarning", () => {
  it("names the match and offers a recusal before the vote", async () => {
    const onRecuse = vi.fn();
    show([member], onRecuse);

    expect(
      await screen.findByText("В анкете указан участник Исаков Бакыт: учредитель (70%)."),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Взять самоотвод" }));
    expect(onRecuse).toHaveBeenCalledOnce();
  });

  it("stays silent without a match", async () => {
    const { container } = show([]);
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalled();
    });
    expect(container.textContent).toBe("");
  });
});
