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
        title="Modulo em preparo"
        description="Essa tela usa o novo padrao visual e sera conectada ao backend na proxima etapa."
      />
    </div>
  );
}
