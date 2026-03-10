import React from "react";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "@/components/layout/page-header";
import { PagePlaceholder } from "@/components/layout/page-placeholder";

describe("layout page components", () => {
  it("renders page header with breadcrumbs and actions", () => {
    render(
      <PageHeader
        breadcrumbs={["Home", "Customers"]}
        title="Customer list"
        description="Manage registrations"
        actions={<button type="button">New customer</button>}
      />
    );

    expect(screen.getByText("Home")).toBeInTheDocument();
    expect(screen.getByText(/Customers/)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Customer list" })).toBeInTheDocument();
    expect(screen.getByText("Manage registrations")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "New customer" })).toBeInTheDocument();
  });

  it("renders placeholder with default call-to-action", () => {
    render(
      <PagePlaceholder
        breadcrumbs={["Finance"]}
        title="Reports"
        description="Coming soon"
      />
    );

    expect(screen.getByRole("heading", { name: "Reports" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Novo registro/i })).toBeInTheDocument();
  });

  it("supports custom call-to-action label", () => {
    render(
      <PagePlaceholder
        breadcrumbs={["Home", "Billing"]}
        title="Invoices"
        description="Manage invoices"
        ctaLabel="Create invoice"
      />
    );

    expect(screen.getByRole("button", { name: /Create invoice/i })).toBeInTheDocument();
  });
});
