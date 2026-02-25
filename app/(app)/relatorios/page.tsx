import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function RelatoriosPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Financeiro", "Relatorios"]}
      title="Relatorios"
      description="Filtros operacionais com exportacao e impressao por periodo."
      ctaLabel="Gerar relatorio"
    />
  );
}
