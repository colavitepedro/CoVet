import { RouteLoading } from "@/components/layout/route-loading";

export default function InternacaoLoading() {
  return (
    <RouteLoading
      title="Carregando internação"
      description="Preparando leitos, pacientes e movimentações clínicas."
      summaryCards={3}
      rows={5}
    />
  );
}
