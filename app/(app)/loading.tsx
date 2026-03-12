import { Card, CardBody, CardHeader, Skeleton } from "@/components/ui";

export default function AppLoading() {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <section style={{ display: "grid", gap: 10 }}>
        <Skeleton style={{ height: 18, width: 180 }} />
        <Skeleton style={{ height: 38, width: 320 }} />
        <Skeleton style={{ height: 14, width: 420, maxWidth: "100%" }} />
      </section>

      <Card>
        <CardHeader title="Carregando painel" description="Preparando dados e estrutura inicial da página." />
        <CardBody>
          <div style={{ display: "grid", gap: 14 }}>
            <Skeleton style={{ height: 72 }} />
            <Skeleton style={{ height: 72 }} />
            <Skeleton style={{ height: 72 }} />
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
