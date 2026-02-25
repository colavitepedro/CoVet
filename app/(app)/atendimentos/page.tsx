import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function AtendimentosPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Opera\u00e7\u00e3o", "Atendimentos"]}
      title="Atendimentos e Prontu\u00e1rio"
      description="Registro cl\u00ednico, evolu\u00e7\u00e3o do paciente e hist\u00f3rico operacional."
      ctaLabel="Novo atendimento"
    />
  );
}
