import { Card, CardBody, CardHeader, Skeleton } from "@/components/ui";

export default function ClientesLoading() {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "grid", gap: 10 }}>
        <Skeleton style={{ height: 18, width: 160 }} />
        <Skeleton style={{ height: 38, width: 220 }} />
        <Skeleton style={{ height: 14, width: 360, maxWidth: "100%" }} />
      </div>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(3, minmax(0, 1fr))" }}>
        {Array.from({ length: 3 }).map((_, index) => (
          <Skeleton key={index} style={{ height: 108, borderRadius: 18 }} />
        ))}
      </div>

      <Card>
        <CardHeader title="Carregando clientes" description="Buscando cadastro inicial e regras de fidelidade." />
        <CardBody>
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: 5 }).map((_, index) => (
              <Skeleton key={index} style={{ height: 54, borderRadius: 14 }} />
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
