import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { RegisterForm } from "./register-form";

const push = vi.fn();
const fetchMock = vi.fn<typeof fetch>();

vi.mock("next/navigation", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  usePathname: () => "/ru/register",
  useRouter: () => ({ push, replace: vi.fn(), prefetch: vi.fn() }),
}));

const validFields: Record<string, string> = {
  ФИО: "Асель Токтогулова",
  Email: "owner@example.test",
  "Пароль, не короче 10 символов": "correct-horse-battery",
  "Полное наименование": "ОсОО «Ала-Тоо Агро»",
  ИНН: "01234567890123",
  "Дата регистрации": "2019-03-14",
  "Юридический адрес": "Бишкек, ул. Примерная, 1",
  Руководитель: "Токтогулова Асель",
  Телефон: "+996555000111",
  "Email компании": "office@example.test",
  "Число сотрудников": "25",
};

function renderForm() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <RegisterForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

function fillAndSubmit(overrides: Record<string, string> = {}) {
  for (const [label, value] of Object.entries({ ...validFields, ...overrides })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
}

function respond(body: unknown, status: number) {
  fetchMock.mockResolvedValue(
    new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  push.mockReset();
  vi.unstubAllGlobals();
});

describe("RegisterForm", () => {
  it("sends the user, the company and the interface locale", async () => {
    respond(
      {
        user: {
          id: "u1",
          email: "owner@example.test",
          full_name: "Асель Токтогулова",
          role: "applicant",
          organization_id: "o1",
          locale: "ru",
          is_active: true,
        },
      },
      201,
    );
    renderForm();

    fillAndSubmit();

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant");
    });
    const rawBody = fetchMock.mock.calls[0]?.[1]?.body;
    if (typeof rawBody !== "string") {
      throw new TypeError("request body must be a JSON string");
    }
    const body = JSON.parse(rawBody) as {
      user: Record<string, unknown>;
      organization: Record<string, unknown>;
    };
    expect(body.user.locale).toBe("ru");
    expect(body.organization.employees_count).toBe(25);
    expect(body.organization.legal_form).toBe("llc");
    expect("website" in body.organization).toBe(false);
  });

  it("checks fields before calling the server", async () => {
    renderForm();

    fillAndSubmit({ ИНН: "123", Телефон: "555" });

    expect(await screen.findByText("ИНН состоит из 14 цифр")).toBeTruthy();
    expect(screen.getByText("Телефон в формате +996XXXXXXXXX")).toBeTruthy();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("puts a server conflict next to the taken fields", async () => {
    respond(
      {
        error: {
          code: "resource.conflict",
          message: "conflict",
          details: [
            { field: "user.email", code: "already_exists", message: "already exists" },
            { field: "organization.inn", code: "already_exists", message: "already exists" },
          ],
        },
      },
      409,
    );
    renderForm();

    fillAndSubmit();

    expect(await screen.findAllByText("Это значение уже используется")).toHaveLength(2);
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
