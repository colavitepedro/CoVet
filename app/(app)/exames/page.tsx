import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function ExamesPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Cadastros", "Exames"]}
      title="Exames"
      description="Solicitacao, acompanhamento e laudos por paciente."
      ctaLabel="Novo exame"
    />
  );
}
