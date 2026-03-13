import { RouteLoading } from "@/components/layout/route-loading";

export default function AtendimentosLoading() {
  return (
    <RouteLoading
      title="Carregando atendimentos"
      description="Montando a fila operacional e o atendimento em foco."
      summaryCards={4}
      rows={6}
    />
  );
}
