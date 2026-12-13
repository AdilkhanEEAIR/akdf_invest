import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("renders the primary variant by default and reacts to clicks", () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Подать заявку</Button>);

    const button = screen.getByRole("button", { name: "Подать заявку" });
    expect(button.getAttribute("data-variant")).toBe("default");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("keeps the label for width, shows a spinner and blocks clicks while loading", () => {
    const onClick = vi.fn();
    const { container } = render(
      <Button loading onClick={onClick}>
        Сохранить
      </Button>,
    );

    const button = screen.getByRole("button", { name: "Сохранить" });
    expect(button.getAttribute("aria-busy")).toBe("true");
    expect(button.hasAttribute("disabled")).toBe(true);
    expect(container.querySelector('[data-slot="button-spinner"]')).not.toBeNull();
    fireEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("passes classes to the child when used as a link", () => {
    render(
      <Button asChild variant="outline">
        <a href="#precheck">Проверить проект</a>
      </Button>,
    );

    const link = screen.getByRole("link", { name: "Проверить проект" });
    expect(link.getAttribute("data-slot")).toBe("button");
    expect(link.getAttribute("data-variant")).toBe("outline");
  });
});
