import { RouteLoading } from "@/components/layout/route-loading";

export default function CalendarioLoading() {
  return (
    <RouteLoading
      title="Carregando calendário"
      description="Preparando a grade mensal e os eventos do período."
      summaryCards={3}
      rows={5}
    />
  );
}
