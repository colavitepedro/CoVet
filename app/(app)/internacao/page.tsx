import { PagePlaceholder } from "@/components/layout/page-placeholder";

export default function InternacaoPage() {
  return (
    <PagePlaceholder
      breadcrumbs={["CoVet", "Operacao", "Internacao"]}
      title="Internacao"
      description="Animais internados, procedimentos por periodo e acompanhamento clinico."
      ctaLabel="Nova internacao"
    />
  );
}
