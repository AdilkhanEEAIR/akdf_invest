import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NativeSelect } from "./native-select";

class SizeObserver {
  observe() {
    return undefined;
  }
  unobserve() {
    return undefined;
  }
  disconnect() {
    return undefined;
  }
}

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", SizeObserver);
  Element.prototype.scrollIntoView = vi.fn();
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderSelect(onChange: (value: string) => void) {
  render(
    <label>
      Region
      <NativeSelect
        defaultValue=""
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        <option value="">Choose a region</option>
        <option value="bishkek">Bishkek</option>
        <option value="osh">Osh</option>
      </NativeSelect>
    </label>,
  );
  return screen.getByRole("combobox", { name: /Region/ });
}

describe("NativeSelect", () => {
  it("opens the site list and picks an option", async () => {
    const onChange = vi.fn<(value: string) => void>();
    const select = renderSelect(onChange);

    fireEvent.keyDown(select, { key: " " });
    fireEvent.click(screen.getByRole("button", { name: "Osh", hidden: true }));

    expect(onChange).toHaveBeenCalledWith("osh");
    expect((select as HTMLSelectElement).value).toBe("osh");
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Osh", hidden: true })).toBeNull();
    });
  });

  it("moves through options with the arrow keys", () => {
    const onChange = vi.fn<(value: string) => void>();
    const select = renderSelect(onChange);

    fireEvent.keyDown(select, { key: "Enter" });
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(select, { key: "ArrowDown" });
    fireEvent.keyDown(select, { key: "Enter" });

    expect(onChange).toHaveBeenLastCalledWith("osh");
  });
});
