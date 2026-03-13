import { RouteLoading } from "@/components/layout/route-loading";

export default function RelatoriosLoading() {
  return (
    <RouteLoading
      title="Carregando relatórios"
      description="Buscando datasets iniciais para agenda, comercial e estoque."
      summaryCards={3}
      rows={5}
    />
  );
}
