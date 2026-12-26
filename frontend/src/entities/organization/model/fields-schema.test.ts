import { describe, expect, it } from "vitest";
import {
  createOrganizationFieldsSchema,
  toOrganizationFields,
  toOrganizationUpdate,
} from "./fields-schema";
import type { Organization } from "./schema";

const organization: Organization = {
  id: "o1",
  legal_name: "ОсОО «Ала-Тоо Агро»",
  legal_form: "llc",
  inn: "01234567890123",
  registration_date: "2019-03-14",
  country_code: "KG",
  region_id: "r1",
  address: "Бишкек, ул. Примерная, 1",
  director_full_name: "Токтогулова Асель",
  contact_phone: "+996555000111",
  contact_email: "office@example.test",
  employees_count: 25,
  website: null,
  founders: [{ full_name: "Токтогулова Асель", share_percent: 100, is_beneficiary: true }],
  managers: [{ full_name: "Токтогулова Асель", position: "Директор" }],
  accounts: [],
};

describe("organization fields", () => {
  it("turns the profile into form values and back", () => {
    const fields = toOrganizationFields(organization);

    expect(fields.website).toBe("");
    expect("id" in fields).toBe(false);
    expect(toOrganizationUpdate(fields).website).toBeNull();
    expect(toOrganizationUpdate({ ...fields, website: "https://example.test" }).website).toBe(
      "https://example.test",
    );
  });

  it("requires a region", () => {
    const schema = createOrganizationFieldsSchema((key) => key);
    const result = schema.safeParse({ ...toOrganizationFields(organization), region_id: "" });

    expect(result.success ? [] : result.error.issues.map((issue) => issue.path[0])).toEqual([
      "region_id",
    ]);
  });
});
