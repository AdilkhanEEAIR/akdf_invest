import { describe, expect, it } from "vitest";
import {
  createRegistrationSchema,
  toRegistrationPayload,
  type RegistrationValues,
} from "./registration-schema";

const schema = createRegistrationSchema((key) => key);

const valid: RegistrationValues = {
  user: { full_name: "Асель", email: "owner@example.test", password: "correct-horse-battery" },
  organization: {
    legal_name: "ОсОО «Ала-Тоо Агро»",
    legal_form: "llc",
    inn: "01234567890123",
    registration_date: "2019-03-14",
    region_id: "region-1",
    address: "Бишкек, 1",
    director_full_name: "Токтогулова Асель",
    contact_phone: "+996555000111",
    contact_email: "office@example.test",
    employees_count: 25,
    website: "",
  },
};

function issuesFor(organization: Partial<RegistrationValues["organization"]>, password?: string) {
  const result = schema.safeParse({
    user: { ...valid.user, ...(password === undefined ? {} : { password }) },
    organization: { ...valid.organization, ...organization },
  });
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("registration schema", () => {
  it("accepts valid data", () => {
    expect(schema.safeParse(valid).success).toBe(true);
  });

  it.each([
    [{ inn: "123" }, "inn"],
    [{ contact_phone: "+7 999 000 11 22" }, "phone"],
    [{ registration_date: "2999-01-01" }, "futureDate"],
    [{ website: "ftp://example.test" }, "url"],
    [{ employees_count: Number.NaN }, "number"],
    [{ region_id: "" }, "required"],
  ] as const)("rejects %o with %s", (organization, message) => {
    expect(issuesFor(organization)).toContain(message);
  });

  it("rejects a short password", () => {
    expect(issuesFor({}, "short")).toEqual(["minLength"]);
  });

  it("builds the request with the locale and without an empty website", () => {
    const payload = toRegistrationPayload(valid, "ky");

    expect(payload.user.locale).toBe("ky");
    expect("website" in payload.organization).toBe(false);
    expect(
      toRegistrationPayload(
        { ...valid, organization: { ...valid.organization, website: "https://example.test" } },
        "ru",
      ).organization.website,
    ).toBe("https://example.test");
  });
});
