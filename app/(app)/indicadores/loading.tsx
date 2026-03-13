import { RouteLoading } from "@/components/layout/route-loading";

export default function IndicadoresLoading() {
  return (
    <RouteLoading
      title="Carregando indicadores"
      description="Calculando métricas do período selecionado."
      summaryCards={4}
      rows={4}
    />
  );
}
