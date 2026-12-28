import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { TabPanel, Tabs, type TabItem } from "./tabs";

type TabId = "summary" | "risk";

const tabs: readonly TabItem<TabId>[] = [
  { id: "summary", label: "Резюме" },
  { id: "risk", label: "Риск" },
];

function Harness() {
  const [value, setValue] = useState<TabId>("summary");
  return (
    <>
      <Tabs label="Разделы карточки" tabs={tabs} value={value} onChange={setValue} />
      <TabPanel id={value}>{value}</TabPanel>
    </>
  );
}

describe("Tabs", () => {
  it("marks the selected tab and switches the panel on click", () => {
    render(<Harness />);

    expect(screen.getByRole("tab", { name: "Резюме" }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: "Риск" }));

    expect(screen.getByRole("tab", { name: "Риск" }).getAttribute("aria-selected")).toBe("true");
    expect(screen.getByRole("tab", { name: "Резюме" }).getAttribute("aria-selected")).toBe("false");
    expect(screen.getByRole("tabpanel").textContent).toBe("risk");
  });

  it("draws one decorative pill cut by a clip path", () => {
    const { container } = render(<Harness />);

    const indicator = container.querySelector<HTMLElement>('[data-slot="sliding-pill"]');
    expect(indicator?.getAttribute("aria-hidden")).toBe("true");
    expect(indicator?.style.clipPath).toContain("inset(");
    expect(indicator?.textContent).toBe("");
  });

  it("slides the indicator after a pointer click but not after a keyboard press", () => {
    const { container } = render(<Harness />);
    const indicator = () => container.querySelector('[data-slot="sliding-pill"]');

    fireEvent.click(screen.getByRole("tab", { name: "Риск" }), { detail: 0 });
    expect(indicator()?.hasAttribute("data-animated")).toBe(false);

    fireEvent.click(screen.getByRole("tab", { name: "Резюме" }), { detail: 1 });
    expect(indicator()?.getAttribute("data-animated")).toBe("true");
  });
});
