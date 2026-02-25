import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function CaixaPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Financeiro", "Caixa"]}
      title="Caixa e Financeiro"
      description="Entradas, saidas e consolidado diario de operacao."
      ctaLabel="Novo lancamento"
    />
  );
}
