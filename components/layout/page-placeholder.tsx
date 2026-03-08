import { Plus } from "lucide-react";
import { PageHeader } from "./page-header";
import { Button, EmptyState } from "@/components/ui";

interface PagePlaceholderProps {
  breadcrumbs: string[];
  title: string;
  description: string;
  ctaLabel?: string;
}

export function PagePlaceholder({
  breadcrumbs,
  title,
  description,
  ctaLabel = "Novo registro"
}: PagePlaceholderProps) {
  return (
    <div style={{ display: "grid", gap: 16 }}>
      <PageHeader
        breadcrumbs={breadcrumbs}
        title={title}
        description={description}
        actions={
          <Button type="button">
            <Plus size={15} /> {ctaLabel}
          </Button>
        }
      />
      <EmptyState
        title="Módulo em preparo"
        description="Esta tela segue o novo padrão visual e receberá funcionalidades completas nas próximas etapas."
      />
    </div>
  );
}
