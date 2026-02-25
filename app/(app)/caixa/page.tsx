import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function CaixaPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Financeiro", "Caixa"]}
      title="Caixa e Financeiro"
      description="Entradas, sa\u00eddas e consolidado di\u00e1rio de opera\u00e7\u00e3o."
      ctaLabel="Novo lan\u00e7amento"
    />
  );
}
