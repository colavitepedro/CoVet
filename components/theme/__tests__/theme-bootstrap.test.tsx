import React from "react";
import { render, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ThemeBootstrap } from "@/components/theme/theme-bootstrap";

const mockState = vi.hoisted(() => ({
  initializeTheme: vi.fn()
}));

vi.mock("@/lib/theme", () => ({
  initializeTheme: mockState.initializeTheme
}));

describe("ThemeBootstrap", () => {
  it("initializes theme on mount", async () => {
    render(<ThemeBootstrap />);

    await waitFor(() => {
      expect(mockState.initializeTheme).toHaveBeenCalledTimes(1);
    });
  });
});
