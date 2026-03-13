import { RouteLoading } from "@/components/layout/route-loading";

export default function CaixaLoading() {
  return (
    <RouteLoading
      title="Carregando caixa"
      description="Buscando movimentos, saldos e últimas operações."
      summaryCards={3}
      rows={5}
    />
  );
}
