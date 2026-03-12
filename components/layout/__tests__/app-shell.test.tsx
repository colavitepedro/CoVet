import React, { type AnchorHTMLAttributes, type ComponentProps, type ReactNode } from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/app-shell";

const mockState = vi.hoisted(() => ({
  usePathname: vi.fn(),
  useRouter: vi.fn(),
  createSupabaseBrowserClient: vi.fn()
}));

vi.mock("next/navigation", () => ({
  usePathname: mockState.usePathname,
  useRouter: mockState.useRouter
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    prefetch: _prefetch,
    ...props
  }: {
    href: string;
    children: ReactNode;
    prefetch?: boolean | null;
  } & AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...props}>
      {children}
    </a>
  )
}));

vi.mock("next/dynamic", async () => {
  const React = await import("react");

  return {
    default: (loader: () => Promise<unknown>) => {
      return function MockDynamicComponent(props: Record<string, unknown>) {
        const [Component, setComponent] = React.useState<React.ComponentType<Record<string, unknown>> | null>(null);

        React.useEffect(() => {
          let active = true;

          void loader().then((loaded) => {
            const resolved =
              ((typeof loaded === "function"
                ? loaded
                : null) as React.ComponentType<Record<string, unknown>> | null) ??
              ((loaded as { default?: React.ComponentType<Record<string, unknown>> } | null)?.default ?? null) ??
              (loaded && typeof loaded === "object"
                ? ((Object.values(loaded as Record<string, unknown>)[0] as React.ComponentType<
                    Record<string, unknown>
                  > | undefined) ?? null)
                : null);

            if (active && resolved) {
              setComponent(() => resolved);
            }
          });

          return () => {
            active = false;
          };
        }, []);

        return Component ? <Component {...props} /> : null;
      };
    }
  };
});

vi.mock("@/lib/supabase/browser", () => ({
  createSupabaseBrowserClient: mockState.createSupabaseBrowserClient
}));

vi.mock("@/components/ui/dropdown", () => ({
  Dropdown: ({
    items
  }: {
    items: Array<{ id: string; label: string; onSelect: () => void | Promise<void> }>;
  }) => (
    <div data-testid="user-dropdown">
      {items.map((item) => (
        <button key={item.id} type="button" onClick={() => void item.onSelect()}>
          {item.label}
        </button>
      ))}
    </div>
  )
}));

interface RouterMock {
  push: ReturnType<typeof vi.fn>;
  refresh: ReturnType<typeof vi.fn>;
  prefetch: ReturnType<typeof vi.fn>;
}

let routerMock: RouterMock;

function renderShell(overrides: Partial<ComponentProps<typeof AppShell>> = {}) {
  return render(
    <AppShell
      clinicName="CoVet Clinic"
      userEmail="john.doe@clinic.test"
      userDisplayName="John Doe"
      permissions={["customers.read"]}
      roleName="Attendant"
      memberships={[
        {
          clinicId: "clinic-1",
          clinicName: "CoVet Clinic",
          roleId: "role-1",
          roleName: "Attendant",
          themeId: "oceano",
          activatedAt: null
        }
      ]}
      activeClinicId="clinic-1"
      {...overrides}
    >
      <div>Dashboard content</div>
    </AppShell>
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("AppShell", () => {
  beforeEach(() => {
    routerMock = {
      push: vi.fn(),
      refresh: vi.fn(),
      prefetch: vi.fn()
    };

    mockState.usePathname.mockReset();
    mockState.usePathname.mockReturnValue("/clientes");

    mockState.useRouter.mockReset();
    mockState.useRouter.mockReturnValue(routerMock);

    mockState.createSupabaseBrowserClient.mockReset();
    mockState.createSupabaseBrowserClient.mockReturnValue(null);
  });

  it("renders only menu entries allowed by permissions", () => {
    renderShell({ permissions: ["customers.read"] });

    expect(screen.getByRole("link", { name: /Dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Clientes/i })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Vacinas/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Relatórios/i })).not.toBeInTheDocument();
  });

  it("signs out and redirects when user selects logout", async () => {
    const user = userEvent.setup();
    const signOut = vi.fn().mockResolvedValue(undefined);
    mockState.createSupabaseBrowserClient.mockReturnValue({
      auth: { signOut }
    });

    renderShell();
    await user.click(await screen.findByRole("button", { name: "Sair" }));

    await waitFor(() => {
      expect(signOut).toHaveBeenCalledTimes(1);
      expect(routerMock.push).toHaveBeenCalledWith("/login");
      expect(routerMock.refresh).toHaveBeenCalledTimes(1);
    });
  });

  it("redirects even when supabase client is unavailable", async () => {
    const user = userEvent.setup();
    mockState.createSupabaseBrowserClient.mockReturnValue(null);

    renderShell();
    await user.click(await screen.findByRole("button", { name: "Sair" }));

    await waitFor(() => {
      expect(routerMock.push).toHaveBeenCalledWith("/login");
      expect(routerMock.refresh).toHaveBeenCalledTimes(1);
    });
  });

  it("switches clinic and refreshes shell", async () => {
    const user = userEvent.setup();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    renderShell({
      memberships: [
        {
          clinicId: "clinic-1",
          clinicName: "CoVet Clinic",
          roleId: "role-1",
          roleName: "Attendant",
          themeId: "oceano",
          activatedAt: null
        },
        {
          clinicId: "clinic-2",
          clinicName: "CoVet East",
          roleId: "role-2",
          roleName: "Admin",
          themeId: "oceano",
          activatedAt: null
        }
      ]
    });

    await user.selectOptions(screen.getByRole("combobox"), "clinic-2");

    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        "/api/active-clinic",
        expect.objectContaining({ method: "POST" })
      );
      expect(routerMock.refresh).toHaveBeenCalledTimes(1);
    });
  });

  it("opens quick actions and routes to the selected flow", async () => {
    const user = userEvent.setup();

    renderShell({
      permissions: ["agenda.write", "quotes.write"]
    });

    await user.click(await screen.findByRole("button", { name: /Ações rápidas/i }));
    await user.click(await screen.findByRole("button", { name: /Novo agendamento/i }));

    expect(routerMock.push).toHaveBeenCalledWith("/agenda?novo=1");
  });
});

