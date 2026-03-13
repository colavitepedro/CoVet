import { RouteLoading } from "@/components/layout/route-loading";

export default function AuditoriaLoading() {
  return (
    <RouteLoading
      title="Carregando auditoria"
      description="Buscando eventos recentes e histórico operacional."
      summaryCards={3}
      rows={6}
    />
  );
}
