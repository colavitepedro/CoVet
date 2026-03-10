import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable, Drawer, Dropdown, Modal, Tabs, ToastStack } from "@/components/ui";

describe("ui interactive widgets", () => {
  it("opens dropdown, selects item and closes menu", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(
      <Dropdown
        trigger={<span>Menu</span>}
        items={[{ id: "edit", label: "Edit", onSelect }]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Menu" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("closes dropdown on outside click", async () => {
    const user = userEvent.setup();

    render(
      <Dropdown
        trigger={<span>Actions</span>}
        items={[{ id: "archive", label: "Archive", onSelect: () => undefined }]}
      />
    );

    await user.click(screen.getByRole("button", { name: "Actions" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();

    fireEvent.mouseDown(document.body);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("handles modal visibility and close actions", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(
      <Modal open={false} title="Settings" onClose={onClose}>
        Body
      </Modal>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <Modal
        open
        title="Settings"
        onClose={onClose}
        footer={<button type="button">Save</button>}
      >
        Body
      </Modal>
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();

    fireEvent.keyDown(window, { key: "Escape" });
    await user.click(screen.getByRole("button", { name: "Fechar" }));

    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("renders drawer only when open", async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    const { rerender } = render(
      <Drawer open={false} title="Filters" onClose={onClose}>
        Content
      </Drawer>
    );

    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    rerender(
      <Drawer open title="Filters" onClose={onClose}>
        Content
      </Drawer>
    );

    expect(screen.getByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("Content")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Fechar" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("updates active tab and triggers onChange", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();

    render(
      <Tabs
        value="summary"
        onChange={onChange}
        options={[
          { value: "summary", label: "Summary" },
          { value: "history", label: "History" }
        ]}
      />
    );

    expect(screen.getByRole("tab", { name: "Summary" })).toHaveAttribute(
      "aria-selected",
      "true"
    );

    await user.click(screen.getByRole("tab", { name: "History" }));
    expect(onChange).toHaveBeenCalledWith("history");
  });

  it("renders toast stack only when there are messages", () => {
    const { rerender } = render(<ToastStack messages={[]} />);
    expect(screen.queryByText("Saved")).not.toBeInTheDocument();

    rerender(
      <ToastStack
        messages={[
          { id: "1", title: "Saved", description: "Record was updated" },
          { id: "2", title: "Queued" }
        ]}
      />
    );

    expect(screen.getByText("Saved")).toBeInTheDocument();
    expect(screen.getByText("Record was updated")).toBeInTheDocument();
    expect(screen.getByText("Queued")).toBeInTheDocument();
  });

  it("renders table rows with pagination actions", async () => {
    const user = userEvent.setup();
    const onPreviousPage = vi.fn();
    const onNextPage = vi.fn();

    render(
      <DataTable
        data={[{ id: "1", owner: "Ana", total: 120 }]}
        columns={[
          { key: "owner", header: "Owner" },
          {
            key: "total",
            header: "Total",
            render: (row) => `USD ${row.total}`
          }
        ]}
        totalLabel="1 result"
        page={1}
        totalPages={3}
        onPreviousPage={onPreviousPage}
        onNextPage={onNextPage}
      />
    );

    expect(screen.getByText("Ana")).toBeInTheDocument();
    expect(screen.getByText("USD 120")).toBeInTheDocument();
    expect(screen.getByText("1 result")).toBeInTheDocument();

    const previous = screen.getByRole("button", { name: "Anterior" });
    const next = screen.getByRole("button", { name: "Próxima" });
    expect(previous).toBeDisabled();
    expect(next).toBeEnabled();

    await user.click(next);
    expect(onNextPage).toHaveBeenCalledTimes(1);
    expect(onPreviousPage).not.toHaveBeenCalled();
  });

  it("renders table empty state", () => {
    render(
      <DataTable
        data={[]}
        columns={[{ key: "name", header: "Name" }]}
        emptyMessage="Nothing here"
      />
    );

    expect(screen.getByText("Nothing here")).toBeInTheDocument();
  });
});
