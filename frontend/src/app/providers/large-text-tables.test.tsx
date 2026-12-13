import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { LargeTextTables } from "./large-text-tables";

afterEach(() => {
  document.documentElement.removeAttribute("data-a11y-size");
});

function Table() {
  return (
    <table>
      <thead>
        <tr>
          <th scope="col">Заявка</th>
          <th scope="col">Сумма</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">APP-000001</th>
          <td>450 000 USD</td>
        </tr>
      </tbody>
    </table>
  );
}

describe("LargeTextTables", () => {
  it("labels table cells with their column headers at large text", async () => {
    document.documentElement.setAttribute("data-a11y-size", "200");
    const { getByText } = render(
      <>
        <LargeTextTables />
        <Table />
      </>,
    );

    await waitFor(() => {
      expect(getByText("450 000 USD").getAttribute("data-label")).toBe("Сумма");
    });
    expect(getByText("APP-000001").getAttribute("role")).toBe("rowheader");
  });

  it("leaves tables alone at the normal size", async () => {
    const { getByText } = render(
      <>
        <LargeTextTables />
        <Table />
      </>,
    );

    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(getByText("450 000 USD").hasAttribute("data-label")).toBe(false);
  });
});
