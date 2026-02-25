import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function IndicadoresPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Gestao", "Indicadores"]}
      title="Indicadores"
      description="Visao executiva de desempenho operacional e comercial."
      ctaLabel="Novo painel"
    />
  );
}
