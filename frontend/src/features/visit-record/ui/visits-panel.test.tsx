import messages from "@messages/ru.json";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { VisitsPanel } from "./visits-panel";

const upload = vi.hoisted(() => vi.fn<(path: string, options: { form: FormData }) => unknown>());

vi.mock("@/shared/api", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  apiUpload: upload,
}));

const visit = {
  id: "v1",
  project_id: "p1",
  visited_on: "2026-11-05",
  participants: "Аналитик фонда",
  findings: "Фундамент готов",
  created_by: "Аналитик",
  photos: [{ id: "f1", filename: "photo-1.jpg" }],
};

beforeEach(() => {
  upload.mockResolvedValue(visit);
  vi.stubGlobal(
    "fetch",
    vi.fn(() => Promise.resolve(Response.json({ items: [visit] }))),
  );
});

afterEach(() => {
  upload.mockReset();
  vi.unstubAllGlobals();
});

function renderPanel(canManage: boolean) {
  render(
    <NextIntlClientProvider locale="ru" messages={messages}>
      <QueryClientProvider client={new QueryClient()}>
        <VisitsPanel projectId="p1" canManage={canManage} />
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
}

describe("VisitsPanel", () => {
  it("shows photos and hides the button from the board", async () => {
    renderPanel(false);

    const photo = await screen.findByAltText(/^Фото 1, выезд/);
    expect(photo.getAttribute("src")).toBe("/api/v1/portfolio/files/f1");
    expect(screen.queryByRole("button", { name: "Записать выезд" })).toBeNull();
  });

  it("warns about a heavy photo and sends the rest", async () => {
    renderPanel(true);

    fireEvent.click(await screen.findByRole("button", { name: "Записать выезд" }));
    const form = within(await screen.findByRole("dialog"));
    fireEvent.change(form.getByLabelText("Кто участвовал"), { target: { value: "Аналитик" } });
    fireEvent.change(form.getByLabelText("Что увидели"), { target: { value: "Стены готовы" } });
    const photos = form.getByLabelText("Фотографии, необязательно");
    const heavy = new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.png");
    fireEvent.change(photos, { target: { files: [heavy] } });
    fireEvent.click(form.getByRole("button", { name: "Сохранить" }));
    expect(form.getByText("Файл big.png больше 5 МБ")).toBeTruthy();
    expect(upload).not.toHaveBeenCalled();

    const files = [new File(["1"], "one.png"), new File(["2"], "two.png")];
    fireEvent.change(photos, { target: { files } });
    fireEvent.click(form.getByRole("button", { name: "Сохранить" }));

    await waitFor(() => {
      expect(upload).toHaveBeenCalledTimes(1);
    });
    const [path, options] = upload.mock.calls[0] ?? ["", { form: new FormData() }];
    expect(path).toBe("/portfolio/projects/p1/visits");
    expect(options.form.getAll("photos")).toHaveLength(2);
  });
});
