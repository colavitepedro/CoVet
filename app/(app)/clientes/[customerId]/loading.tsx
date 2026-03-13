import { RouteLoading } from "@/components/layout/route-loading";

export default function ClienteProfileLoading() {
  return (
    <RouteLoading
      title="Carregando perfil do cliente"
      description="Buscando cadastro, pets, pacotes e histórico de fidelidade."
      summaryCards={3}
      rows={5}
    />
  );
}
