import { RouteLoading } from "@/components/layout/route-loading";

export default function MeuPerfilLoading() {
  return (
    <RouteLoading
      title="Carregando perfil"
      description="Buscando dados pessoais, segurança e preferências."
      summaryCards={2}
      rows={4}
    />
  );
}
