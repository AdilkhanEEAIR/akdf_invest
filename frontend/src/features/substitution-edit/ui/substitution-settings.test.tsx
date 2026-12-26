import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays, isoDay } from "@/shared/lib";
import { ToastProvider } from "@/shared/ui";
import { SubstitutionSettings } from "./substitution-settings";

const row = {
  id: "s1",
  substitute_id: "u2",
  substitute_name: "Нурлан Осмонов",
  starts_on: "2026-12-27",
  ends_on: "2027-01-05",
  state: "active",
};
const today = isoDay(new Date());
const posts: { url: string; body: unknown }[] = [];
let list: object = {};
let refusal: object | null = null;

beforeEach(() => {
  refusal = null;
  list = { items: [], replacing: [], people: [{ id: "u2", full_name: "Нурлан Осмонов" }] };
  vi.stubGlobal(
    "fetch",
    vi.fn<typeof fetch>((input, init) => {
      const url = input instanceof Request ? input.url : input.toString();
      if (init?.method === "POST") {
        posts.push({ url, body: typeof init.body === "string" ? JSON.parse(init.body) : null });
        return Promise.resolve(
          refusal ? Response.json(refusal, { status: 422 }) : Response.json(row),
        );
      }
      return Promise.resolve(Response.json(list));
    }),
  );
});

afterEach(() => {
  posts.length = 0;
  vi.unstubAllGlobals();
});

function show(userId: string | null = null) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages} timeZone="UTC">
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <SubstitutionSettings userId={userId} />
        </ToastProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function fill(days: number) {
  fireEvent.click(await screen.findByRole("button", { name: "Назначить заместителя" }));
  fireEvent.change(screen.getByLabelText("Кто заменит"), { target: { value: "u2" } });
  fireEvent.change(screen.getByLabelText("Последний день"), {
    target: { value: addDays(today, days) },
  });
  fireEvent.click(screen.getByRole("button", { name: "Назначить" }));
}

describe("SubstitutionSettings", () => {
  it("sets a colleague from today", async () => {
    show();
    await fill(5);

    await waitFor(() => {
      expect(posts).toEqual([
        {
          url: "/api/v1/users/me/substitutions",
          body: { substitute_id: "u2", starts_on: today, ends_on: addDays(today, 5) },
        },
      ]);
    });
  });

  it("refuses more than ninety days before asking the server", async () => {
    show();
    await fill(90);

    expect(screen.getByText("Не дольше 90 дней")).toBeTruthy();
    expect(posts).toEqual([]);
  });

  it("explains that the colleague is away too", async () => {
    refusal = {
      error: {
        code: "validation.failed",
        message: "Данные не прошли проверку",
        details: [{ field: "substitute_id", code: "busy", message: "busy" }],
        request_id: "r",
      },
    };
    show("u1");
    await fill(2);

    expect(await screen.findByText("Этого человека самого в эти дни замещают")).toBeTruthy();
    expect(posts[0]?.url).toBe("/api/v1/admin/users/u1/substitutions");
  });

  it("ends an active substitution after a question", async () => {
    list = {
      items: [row, { ...row, id: "s0", state: "finished" }],
      replacing: [{ full_name: "Асель Асанова", ends_on: "2027-01-02" }],
      people: [{ id: "u2", full_name: "Нурлан Осмонов" }],
    };
    show();

    expect(await screen.findByText(/Вы замещаете: Асель Асанова/)).toBeTruthy();
    expect(screen.getAllByText("Нурлан Осмонов")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Закончить" }));
    expect(posts).toEqual([]);
    fireEvent.click(await screen.findByRole("button", { name: "Закончить" }));

    await waitFor(() => {
      expect(posts[0]?.url).toBe("/api/v1/users/me/substitutions/s1/cancel");
    });
  });

  it("says when there is nobody to stand in", async () => {
    list = { items: [], replacing: [], people: [] };
    show();

    expect(await screen.findByText(/Заместить некому/)).toBeTruthy();
  });
});
