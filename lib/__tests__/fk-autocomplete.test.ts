import { describe, expect, it, vi } from "vitest";
import {
  searchCatalogItemOptions,
  searchCustomerOptions,
  searchPackageOptions,
  searchPetOptions,
  searchProfessionalOptions,
  searchVaccinationOptions
} from "@/lib/fk-autocomplete";

type Row = Record<string, unknown>;

function createSupabaseMock(rows: Row[], error: { message: string } | null = null) {
  const builder = {
    data: rows,
    error,
    select: vi.fn(),
    eq: vi.fn(),
    in: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    or: vi.fn()
  };

  builder.select.mockReturnValue(builder);
  builder.eq.mockReturnValue(builder);
  builder.in.mockReturnValue(builder);
  builder.order.mockReturnValue(builder);
  builder.limit.mockReturnValue(builder);
  builder.or.mockReturnValue(builder);

  const client = {
    from: vi.fn(() => builder),
    rpc: vi.fn(async () => ({ data: rows, error }))
  };

  return { client, builder };
}

describe("fk-autocomplete", () => {
  it("busca clientes e retorna mapeamento de opcoes", async () => {
    const { client, builder } = createSupabaseMock([
      { id: "c-1", full_name: "Ana Silva", email: "ana@clinic.test", phone: null }
    ]);

    const result = await searchCustomerOptions(client as never, "clinic-1", "ana");

    expect(client.from).toHaveBeenCalledWith("customers");
    expect(builder.or).toHaveBeenCalledWith(
      "full_name.ilike.%ana%,email.ilike.%ana%,phone.ilike.%ana%"
    );
    expect(result).toEqual([
      {
        value: "c-1",
        label: "Ana Silva",
        description: "ana@clinic.test"
      }
    ]);
  });

  it("busca pets filtrando por tutor quando customerId e informado", async () => {
    const { client, builder } = createSupabaseMock([{ id: "p-1", name: "Thor", species: "Canino" }]);

    const result = await searchPetOptions(client as never, "clinic-1", "th", {
      customerId: "c-1",
      limit: 5
    });

    expect(builder.eq).toHaveBeenCalledWith("customer_id", "c-1");
    expect(builder.limit).toHaveBeenCalledWith(5);
    expect(result).toEqual([{ value: "p-1", label: "Thor", description: "Canino" }]);
  });

  it("sanitiza termo para busca de pacote antes de montar filtro ilike", async () => {
    const { client, builder } = createSupabaseMock([]);

    await searchPackageOptions(client as never, "clinic-1", "pa,co%te");

    expect(builder.or).toHaveBeenCalledWith("name.ilike.%pa co te%,code.ilike.%pa co te%");
  });

  it("nao aplica filtro de ativo quando includeInactive=true para catalogo", async () => {
    const { client, builder } = createSupabaseMock([
      { id: "i-1", name: "Raio X", sku: "RX-01", kind: "service", grooming_service_kind: null }
    ]);

    const result = await searchCatalogItemOptions(client as never, "clinic-1", "raio", {
      includeInactive: true
    });

    const hasIsActiveFilter = builder.eq.mock.calls.some(
      ([column, value]) => column === "is_active" && value === true
    );

    expect(hasIsActiveFilter).toBe(false);
    expect(result).toEqual([
      {
        value: "i-1",
        label: "Raio X",
        description: "Clínica - RX-01"
      }
    ]);
  });

  it("aplica filtro por tipo no catalogo quando kind e informado", async () => {
    const { client, builder } = createSupabaseMock([
      { id: "i-2", name: "Consulta", sku: "SV-01", kind: "service", grooming_service_kind: null }
    ]);

    await searchCatalogItemOptions(client as never, "clinic-1", "consulta", {
      kind: "service"
    });

    expect(builder.eq).toHaveBeenCalledWith("kind", "service");
  });

  it("aplica filtro por modalidade do banho e tosa no catalogo", async () => {
    const { client, builder } = createSupabaseMock([
      {
        id: "i-3",
        name: "Banho premium",
        sku: "GT-01",
        kind: "grooming",
        grooming_service_kind: "bath"
      }
    ]);

    const result = await searchCatalogItemOptions(client as never, "clinic-1", "banho", {
      kind: "grooming",
      groomingKinds: ["bath", "bath_trim"]
    });

    expect(builder.eq).toHaveBeenCalledWith("kind", "grooming");
    expect(builder.in).toHaveBeenCalledWith("grooming_service_kind", ["bath", "bath_trim"]);
    expect(result).toEqual([
      {
        value: "i-3",
        label: "Banho premium",
        description: "Banho e Tosa - Banho - GT-01"
      }
    ]);
  });

  it("busca vacinas filtrando por cliente e pet", async () => {
    const { client, builder } = createSupabaseMock([
      { id: "v-1", vaccine_name: "Antirrabica", dose: "1a dose", status: "scheduled" }
    ]);

    const result = await searchVaccinationOptions(client as never, "clinic-1", "anti", {
      customerId: "c-1",
      petId: "p-1",
      limit: 10
    });

    expect(builder.eq).toHaveBeenCalledWith("customer_id", "c-1");
    expect(builder.eq).toHaveBeenCalledWith("pet_id", "p-1");
    expect(builder.limit).toHaveBeenCalledWith(10);
    expect(result).toEqual([
      {
        value: "v-1",
        label: "Antirrabica",
        description: "1a dose - scheduled"
      }
    ]);
  });

  it("busca profissionais ativos e prioriza o nome completo", async () => {
    const { client } = createSupabaseMock([
      {
        user_id: "11111111-1111-1111-1111-111111111111",
        full_name: "Marina Costa",
        email: "vet1@clinic.test",
        role_name: "Administrador",
        role_code: "ADMIN"
      },
      {
        user_id: "22222222-2222-2222-2222-222222222222",
        full_name: null,
        email: "gabriel.brito@clinic.test",
        role_name: "Funcionario",
        role_code: "FUNCIONARIO"
      }
    ]);

    const result = await searchProfessionalOptions(client as never, "clinic-1", "func");

    expect(client.rpc).toHaveBeenCalledWith("list_clinic_professionals", {
      p_clinic_id: "clinic-1"
    });
    expect(result).toEqual([
      {
        value: "22222222-2222-2222-2222-222222222222",
        label: "Gabriel Brito",
        description: "Funcionario - gabriel.brito@clinic.test"
      }
    ]);
  });
});
