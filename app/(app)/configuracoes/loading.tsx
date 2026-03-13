import { RouteLoading } from "@/components/layout/route-loading";

export default function ConfiguracoesLoading() {
  return (
    <RouteLoading
      title="Carregando sistema"
      description="Buscando usuários, acessos e configurações da clínica."
      summaryCards={3}
      rows={5}
    />
  );
}
