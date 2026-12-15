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
  "Регион регистрации": "r-bishkek",
};

const regions = {
  items: [
    {
      id: "r-bishkek",
      code: "bishkek",
      name_ru: "Бишкек",
      name_ky: "Бишкек",
      name_en: "Bishkek",
      latitude: 42.87,
      longitude: 74.59,
      is_active: true,
    },
    {
      id: "r-jalal-abad",
      code: "jalal_abad",
      name_ru: "Джалал-Абадская область",
      name_ky: "Жалал-Абад облусу",
      name_en: "Jalal-Abad Region",
      latitude: 40.93,
      longitude: 73,
      is_active: true,
    },
    {
      id: "r-old",
      code: "old",
      name_ru: "Упразднённый регион",
      name_ky: "Жоюлган аймак",
      name_en: "Abolished region",
      latitude: 41,
      longitude: 73,
      is_active: false,
    },
    {
      id: "r-batken",
      code: "batken",
      name_ru: "Баткенская область",
      name_ky: "Баткен облусу",
      name_en: "Batken Region",
      latitude: 40.06,
      longitude: 70.82,
      is_active: true,
    },
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function registerCalls() {
  return fetchMock.mock.calls.filter(([input]) => urlOf(input).endsWith("/auth/register"));
}

function renderForm() {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <RegisterForm />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

async function fillAndSubmit(overrides: Record<string, string> = {}) {
  await screen.findByRole("option", { name: "Бишкек" });
  for (const [label, value] of Object.entries({ ...validFields, ...overrides })) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
  fireEvent.click(screen.getByRole("button", { name: "Зарегистрироваться" }));
}

function respond(body: unknown, status: number) {
  fetchMock.mockImplementation((input) =>
    Promise.resolve(
      urlOf(input).includes("/references/regions")
        ? Response.json(regions)
        : Response.json(body, { status }),
    ),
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
  it("keeps letters out of the phone and cuts the tax id", async () => {
    respond({}, 201);
    renderForm();
    await screen.findByRole("option", { name: "Бишкек" });

    const phone = screen.getByLabelText<HTMLInputElement>("Телефон");
    const inn = screen.getByLabelText<HTMLInputElement>("ИНН");
    fireEvent.change(phone, { target: { value: "+996тпаа555abc123456789" } });
    fireEvent.change(inn, { target: { value: "2131232456789087654356" } });

    expect(phone.value).toBe("+996555123456");
    expect(inn.value).toBe("21312324567890");
    expect(screen.getByText("Ровно 14 цифр")).toBeTruthy();
  });

  it("marks a section complete once its fields are valid", async () => {
    respond({}, 201);
    renderForm();
    await screen.findByRole("option", { name: "Бишкек" });

    expect(screen.queryByText("Заполнено")).toBeNull();
    fireEvent.change(screen.getByLabelText("ФИО"), { target: { value: "Асель Токтогулова" } });
    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner@example.test" } });
    expect(screen.queryByText("Заполнено")).toBeNull();
    fireEvent.change(screen.getByLabelText("Пароль, не короче 10 символов"), {
      target: { value: "correct-horse-battery" },
    });

    expect(await screen.findByText("Заполнено")).toBeTruthy();
    expect(screen.getByText("Блок «Пользователь» заполнен.")).toBeTruthy();

    fireEvent.change(screen.getByLabelText("Email"), { target: { value: "owner" } });
    await waitFor(() => {
      expect(screen.queryByText("Заполнено")).toBeNull();
    });
  });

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

    await fillAndSubmit();

    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ru/applicant");
    });
    const rawBody = registerCalls()[0]?.[1]?.body;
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
    expect(body.organization.region_id).toBe("r-bishkek");
    expect("website" in body.organization).toBe(false);
  });

  it("checks fields before calling the server", async () => {
    respond({}, 500);
    renderForm();

    await fillAndSubmit({ ИНН: "123", Телефон: "555", "Регион регистрации": "" });

    expect(await screen.findByText("ИНН состоит из 14 цифр")).toBeTruthy();
    expect(screen.getByText("Телефон в формате +996XXXXXXXXX")).toBeTruthy();
    expect(screen.getByLabelText("Регион регистрации").getAttribute("aria-invalid")).toBe("true");
    expect(registerCalls()).toHaveLength(0);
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

    await fillAndSubmit();

    expect(await screen.findAllByText("Это значение уже используется")).toHaveLength(2);
    expect(screen.getByLabelText("Email").getAttribute("aria-invalid")).toBe("true");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("offers only active regions and marks an unknown one from the server", async () => {
    respond(
      {
        error: {
          code: "validation.failed",
          message: "invalid",
          details: [{ field: "organization.region_id", code: "not_found", message: "unknown" }],
        },
      },
      422,
    );
    renderForm();

    await fillAndSubmit();

    expect(screen.queryByRole("option", { name: "Упразднённый регион" })).toBeNull();
    const regionOptions = Array.from(
      screen.getByLabelText<HTMLSelectElement>("Регион регистрации").options,
      (option) => option.textContent,
    );
    expect(regionOptions).toEqual([
      "Выберите регион",
      "Баткенская область",
      "Бишкек",
      "Джалал-Абадская область",
    ]);
    expect(await screen.findByText("Значение не найдено, выберите другое")).toBeTruthy();
  });
});
