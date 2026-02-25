import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function ClientesPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Cadastros", "Clientes e Tutores"]}
      title="Clientes e Tutores"
      description="Cadastro unificado de tutores e pets com filtros operacionais."
      ctaLabel="Novo cliente"
    />
  );
}
