import React, { createRef } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  CollapsibleCardSection,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
  Tooltip
} from "@/components/ui";

describe("ui primitives", () => {
  it("renders button defaults and forwards refs", () => {
    const ref = createRef<HTMLButtonElement>();

    render(<Button ref={ref}>Save</Button>);

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass("ui-button", "primary", "md");
    expect(ref.current).toBe(button);
  });

  it("renders badge with variant classes", () => {
    const { rerender } = render(<Badge>Draft</Badge>);
    expect(screen.getByText("Draft")).toHaveClass("ui-badge", "gray");

    rerender(<Badge variant="green">Active</Badge>);
    expect(screen.getByText("Active")).toHaveClass("ui-badge", "green");
  });

  it("renders card slots and optional description", () => {
    render(
      <Card>
        <CardHeader
          title="Customers"
          description="Latest records"
          actions={<button type="button">Add</button>}
        />
        <CardBody>Rows</CardBody>
      </Card>
    );

    expect(screen.getByRole("heading", { name: "Customers" })).toBeInTheDocument();
    expect(screen.getByText("Latest records")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
    expect(screen.getByText("Rows")).toBeInTheDocument();
  });

  it("collapses and expands card sections", async () => {
    const user = userEvent.setup();

    render(
      <CollapsibleCardSection title="Records" description="Latest items" storageKey="test.records">
        Hidden rows
      </CollapsibleCardSection>
    );

    expect(screen.getByText("Hidden rows")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Recolher Records" }));
    expect(screen.queryByText("Hidden rows")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Expandir Records" }));
    expect(screen.getByText("Hidden rows")).toBeInTheDocument();
  });

  it("renders input with help tooltip and label binding", () => {
    render(<Input id="customer-name" label="Customer" helpText="Search by full name" />);

    expect(screen.getByRole("textbox")).toHaveAttribute("id", "customer-name");
    expect(screen.getByText("Customer")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ajuda: Customer" })).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Search by full name");
  });

  it("applies configured input masks", async () => {
    const user = userEvent.setup();

    render(<Input id="customer-phone" label="Phone" mask="phone" />);

    const input = screen.getByLabelText("Phone");
    await user.type(input, "11987654321");

    expect(input).toHaveValue("(11) 98765-4321");
    expect(input).toHaveAttribute("placeholder", "(00) 00000-0000");
    expect(input).toHaveAttribute("autocomplete", "tel");
  });

  it("applies cpf mask with cpf placeholder", async () => {
    const user = userEvent.setup();

    render(<Input id="customer-cpf" label="CPF" mask="cpf" />);

    const input = screen.getByLabelText("CPF");
    await user.type(input, "12345678901");

    expect(input).toHaveValue("123.456.789-01");
    expect(input).toHaveAttribute("placeholder", "000.000.000-00");
    expect(input).toHaveAttribute("inputmode", "numeric");
  });

  it("renders select options and textarea classes", () => {
    const { container } = render(
      <>
        <Select
          id="status"
          label="Status"
          options={[
            { value: "open", label: "Open" },
            { value: "done", label: "Done" }
          ]}
          defaultValue="done"
        />
        <Textarea id="notes" label="Notes" className="custom-textarea" />
      </>
    );

    const select = screen.getByLabelText("Status");
    expect(select).toHaveValue("done");
    expect(screen.getByRole("option", { name: "Open" })).toHaveValue("open");

    const textarea = screen.getByLabelText("Notes");
    expect(textarea).toHaveClass("ui-textarea", "custom-textarea");
    expect(container.querySelector("label[for='notes']")).toBeTruthy();
  });

  it("renders skeleton size style and empty state action", () => {
    render(
      <>
        <Skeleton width={240} height={32} data-testid="loading" />
        <EmptyState
          title="No data"
          description="There are no items yet"
          action={<button type="button">Create</button>}
        />
      </>
    );

    expect(screen.getByTestId("loading")).toHaveStyle({ width: "240px", height: "32px" });
    expect(screen.getByText("No data")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Create" })).toBeInTheDocument();
  });

  it("renders tooltip with custom children", () => {
    render(
      <Tooltip content="Extra info">
        <span>Hover target</span>
      </Tooltip>
    );

    expect(screen.getByText("Hover target")).toBeInTheDocument();
    expect(screen.getByRole("tooltip")).toHaveTextContent("Extra info");
  });
});
