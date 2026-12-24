import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CompanyEditForm } from "./company-edit-form";

const fetchMock = vi.fn<typeof fetch>();

const organization = {
  id: "o1",
  legal_name: "ОсОО «Ала-Тоо Агро»",
  legal_form: "llc",
  inn: "01234567890123",
  registration_date: "2019-03-14",
  country_code: "KG",
  region_id: "r-bishkek",
  address: "Бишкек, ул. Примерная, 1",
  director_full_name: "Токтогулова Асель",
  contact_phone: "+996555000111",
  contact_email: "office@example.test",
  employees_count: 25,
  website: "https://example.test",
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
  ],
};

function urlOf(input: string | URL | Request): string {
  return input instanceof Request ? input.url : input.toString();
}

function respondWith(update: () => Response) {
  fetchMock.mockImplementation((input, init) => {
    const url = urlOf(input);
    if (url.includes("/references/regions")) {
      return Promise.resolve(Response.json(regions));
    }
    return Promise.resolve(init?.method === "PATCH" ? update() : Response.json(organization));
  });
}

function patchBody(): Record<string, unknown> {
  const call = fetchMock.mock.calls.find(([, init]) => init?.method === "PATCH");
  const body = call?.[1]?.body;
  if (typeof body !== "string") {
    throw new TypeError("PATCH body must be a JSON string");
  }
  return JSON.parse(body) as Record<string, unknown>;
}

function renderForm(onSaved = vi.fn()) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <CompanyEditForm mode="profile" onSaved={onSaved} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return onSaved;
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

describe("CompanyEditForm", () => {
  it("fills the form from the profile and saves the changes", async () => {
    respondWith(() => Response.json({ ...organization, employees_count: 40, website: null }));
    const onSaved = renderForm();

    const employees = await screen.findByLabelText("Число сотрудников");
    await screen.findByRole("option", { name: "Бишкек" });
    expect(screen.getByLabelText<HTMLInputElement>("ИНН").value).toBe("01234567890123");
    const registration = screen.getByRole("group", { name: "Регистрация" });
    expect(within(registration).getByLabelText("Юридический адрес")).toBeTruthy();
    expect(
      within(screen.getByRole("group", { name: "Контакты" })).getByLabelText("Телефон"),
    ).toBeTruthy();
    const region = screen.getByLabelText<HTMLSelectElement>("Регион регистрации");
    expect(region.selectedOptions[0]?.textContent).toBe("Бишкек");
    fireEvent.change(employees, { target: { value: "40" } });
    fireEvent.change(screen.getByLabelText("Сайт, если есть"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText("Изменения сохранены")).toBeTruthy();
    expect(patchBody()).toMatchObject({
      employees_count: 40,
      website: null,
      region_id: "r-bishkek",
    });
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ employees_count: 40 }));
  });

  it("hands its button to the wizard and keeps it ready on an untouched form", async () => {
    respondWith(() => Response.json(organization));
    render(
      <NextIntlClientProvider locale="ru" messages={messages}>
        <QueryClientProvider client={new QueryClient()}>
          <CompanyEditForm
            mode="wizard"
            renderActions={(submit) => <div data-testid="wizard-actions">{submit}</div>}
          />
        </QueryClientProvider>
      </NextIntlClientProvider>,
    );

    const actions = await screen.findByTestId("wizard-actions");
    const submit = within(actions).getByRole<HTMLButtonElement>("button", {
      name: "Сохранить и продолжить",
    });
    expect(submit.disabled).toBe(false);
  });

  it("puts a taken INN next to the field", async () => {
    respondWith(() =>
      Response.json(
        {
          error: {
            code: "resource.conflict",
            message: "conflict",
            details: [{ field: "inn", code: "already_exists", message: "already exists" }],
          },
        },
        { status: 409 },
      ),
    );
    renderForm();

    const save = await screen.findByRole<HTMLButtonElement>("button", { name: "Сохранить" });
    expect(save.disabled).toBe(true);
    fireEvent.change(screen.getByLabelText("ИНН"), { target: { value: "11112222333344" } });
    expect(save.disabled).toBe(false);
    fireEvent.click(save);

    expect(await screen.findByText("Это значение уже используется")).toBeTruthy();
    expect(screen.getByLabelText("ИНН").getAttribute("aria-invalid")).toBe("true");
  });

  it("checks the fields before saving", async () => {
    respondWith(() => Response.json(organization));
    renderForm();

    fireEvent.change(await screen.findByLabelText("Телефон"), { target: { value: "555" } });
    fireEvent.click(screen.getByRole("button", { name: "Сохранить" }));

    expect(await screen.findByText("Телефон в формате +996XXXXXXXXX")).toBeTruthy();
    expect(fetchMock.mock.calls.some(([, init]) => init?.method === "PATCH")).toBe(false);
  });
});
