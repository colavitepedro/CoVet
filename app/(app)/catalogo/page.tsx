import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function CatalogoPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Cadastros", "Produtos e Servicos"]}
      title="Produtos e Servicos"
      description="Catalogo comercial para agenda, orcamentos e consumo interno."
      ctaLabel="Novo item"
    />
  );
}
