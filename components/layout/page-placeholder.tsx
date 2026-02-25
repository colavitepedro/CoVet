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
        title="M\u00f3dulo em preparo"
        description="Esta tela usa o novo padr\u00e3o visual e ser\u00e1 conectada ao backend na pr\u00f3xima etapa."
      />
    </div>
  );
}
