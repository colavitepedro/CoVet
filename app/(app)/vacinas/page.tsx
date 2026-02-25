import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function VacinasPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Cadastros", "Vacinas"]}
      title="Vacinas"
      description="Controle de aplicacao, pendencias e campanhas de vacinacao."
      ctaLabel="Novo registro"
    />
  );
}
