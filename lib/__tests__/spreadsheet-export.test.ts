import { describe, expect, it } from "vitest";
import { buildBrandedSpreadsheetHtml } from "@/lib/spreadsheet-export";

describe("spreadsheet export helpers", () => {
  it("builds branded spreadsheet HTML with clinic header and metadata", () => {
    const html = buildBrandedSpreadsheetHtml({
      filename: "painel-operacional.xls",
      clinicName: "Clínica Exemplo",
      title: "Painel operacional consolidado",
      subtitle: "Período selecionado: Hoje",
      reportLabel: "Relatório gerencial",
      author: "Pedro",
      meta: [
        { label: "Período", value: "Hoje, 12/03/2026" },
        { label: "Gerado por", value: "Pedro" }
      ],
      sections: [
        {
          title: "Clínica emissora",
          lines: ["Clínica Exemplo", "Telefone: (11) 99999-0000"]
        }
      ],
      headers: ["Seção", "Indicador", "Valor"],
      rows: [["KPIs", "Atendimentos no período", "12"]],
      emptyMessage: "Nada para exportar"
    });

    expect(html).toContain("Clínica Exemplo");
    expect(html).toContain("Relatório gerencial");
    expect(html).toContain("Dados do documento");
    expect(html).toContain("Atendimentos no período");
    expect(html).toContain("Emitido por Pedro");
  });
});
