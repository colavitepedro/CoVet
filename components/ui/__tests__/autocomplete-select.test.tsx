import React from "react";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AutocompleteSelect } from "@/components/ui";

describe("AutocompleteSelect", () => {
  it("filtra opcoes locais e seleciona o item", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    const onSelectedLabelChange = vi.fn();

    render(
      <AutocompleteSelect
        id="pet-customer"
        label="Tutor"
        value=""
        onChange={onChange}
        selectedLabel=""
        onSelectedLabelChange={onSelectedLabelChange}
        options={[
          { value: "1", label: "Thor" },
          { value: "2", label: "Bella" },
          { value: "3", label: "Luna" }
        ]}
      />
    );

    const input = screen.getByLabelText("Tutor");
    await user.click(input);
    await user.type(input, "bel");

    expect(screen.getByRole("option", { name: "Bella" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Thor" })).not.toBeInTheDocument();

    await user.click(screen.getByRole("option", { name: "Bella" }));

    expect(onChange).toHaveBeenLastCalledWith("2");
    expect(onSelectedLabelChange).toHaveBeenLastCalledWith("Bella");
  });

  it("faz busca assincrona em tempo real", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn(async (query: string) => {
      if (query === "lu") {
        return [{ value: "3", label: "Luna" }];
      }
      return [];
    });

    render(
      <AutocompleteSelect
        id="exam-customer"
        label="Tutor"
        value=""
        onChange={() => undefined}
        onSearch={onSearch}
        debounceMs={0}
      />
    );

    const input = screen.getByLabelText("Tutor");
    await user.click(input);
    await user.type(input, "Lu");

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith("lu");
    });

    expect(await screen.findByRole("option", { name: "Luna" })).toBeInTheDocument();
  });

  it("respeita tamanho minimo antes de consultar o backend", async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn(async () => []);

    render(
      <AutocompleteSelect
        id="fk-min-search"
        label="Cliente"
        value=""
        onChange={() => undefined}
        onSearch={onSearch}
        debounceMs={0}
        minSearchLength={3}
      />
    );

    const input = screen.getByLabelText("Cliente");
    await user.click(input);
    await user.type(input, "ab");

    await waitFor(() => {
      expect(onSearch).not.toHaveBeenCalled();
    });

    await user.type(input, "c");

    await waitFor(() => {
      expect(onSearch).toHaveBeenCalledWith("abc");
    });
  });

  it("ignora resultado de busca antiga quando existe uma mais recente", async () => {
    const user = userEvent.setup();
    let resolveLu: undefined | ((value: { value: string; label: string }[]) => void);
    let resolveLuna: undefined | ((value: { value: string; label: string }[]) => void);

    const onSearch = vi.fn((query: string) => {
      if (query === "lu") {
        return new Promise<{ value: string; label: string }[]>((resolve) => {
          resolveLu = resolve;
        });
      }
      if (query === "luna") {
        return new Promise<{ value: string; label: string }[]>((resolve) => {
          resolveLuna = resolve;
        });
      }
      return Promise.resolve([]);
    });

    render(
      <AutocompleteSelect
        id="fk-race"
        label="Pet"
        value=""
        onChange={() => undefined}
        onSearch={onSearch}
        debounceMs={0}
      />
    );

    const input = screen.getByLabelText("Pet");
    await user.click(input);
    await user.type(input, "lu");
    await user.type(input, "na");

    if (resolveLuna) resolveLuna([{ value: "luna", label: "Luna" }]);
    expect(await screen.findByRole("option", { name: "Luna" })).toBeInTheDocument();

    if (resolveLu) resolveLu([{ value: "lulu", label: "Lulu" }]);

    await waitFor(() => {
      expect(screen.queryByRole("option", { name: "Lulu" })).not.toBeInTheDocument();
    });
  });

  it("exibe mensagem de vazio quando não encontra resultados", async () => {
    const user = userEvent.setup();

    render(
      <AutocompleteSelect
        id="fk-empty"
        label="Item"
        value=""
        onChange={() => undefined}
        onSearch={async () => []}
        debounceMs={0}
        noResultsText="Nada encontrado"
      />
    );

    const input = screen.getByLabelText("Item");
    await user.click(input);
    await user.type(input, "zz");

    expect(await screen.findByText("Nada encontrado")).toBeInTheDocument();
  });
});
