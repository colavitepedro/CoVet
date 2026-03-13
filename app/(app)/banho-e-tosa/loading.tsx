import { RouteLoading } from "@/components/layout/route-loading";

export default function BanhoETosaLoading() {
  return (
    <RouteLoading
      title="Carregando banho e tosa"
      description="Preparando a rotina do módulo e os próximos serviços."
      summaryCards={3}
      rows={6}
    />
  );
}
