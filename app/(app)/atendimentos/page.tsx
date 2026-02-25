import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function AtendimentosPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Operacao", "Atendimentos"]}
      title="Atendimentos e Prontuario"
      description="Registro clinico, evolucao do paciente e historico operacional."
      ctaLabel="Novo atendimento"
    />
  );
}
