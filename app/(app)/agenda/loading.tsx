import { RouteLoading } from "@/components/layout/route-loading";

export default function AgendaLoading() {
  return (
    <RouteLoading
      title="Carregando agenda"
      description="Preparando visão inicial, filtros e próximos agendamentos."
      summaryCards={3}
      rows={6}
    />
  );
}
