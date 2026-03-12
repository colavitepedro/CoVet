import { Card, CardBody, CardHeader, Skeleton } from "@/components/ui";

export default function EstoqueLoading() {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "grid", gap: 10 }}>
        <Skeleton style={{ height: 18, width: 150 }} />
        <Skeleton style={{ height: 38, width: 220 }} />
        <Skeleton style={{ height: 14, width: 380, maxWidth: "100%" }} />
      </div>

      <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} style={{ height: 100, borderRadius: 18 }} />
        ))}
      </div>

      <Card>
        <CardHeader title="Carregando estoque" description="Buscando posição atual e movimentações recentes." />
        <CardBody>
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} style={{ height: 52, borderRadius: 14 }} />
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
