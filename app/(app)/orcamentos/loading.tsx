import { RouteLoading } from "@/components/layout/route-loading";

export default function OrcamentosLoading() {
  return (
    <RouteLoading
      title="Carregando orçamentos"
      description="Preparando carteira comercial, filtros e rascunhos."
      summaryCards={4}
      rows={6}
    />
  );
}
