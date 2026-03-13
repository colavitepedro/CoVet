import { Card, CardBody, CardHeader, Skeleton } from "@/components/ui";

interface RouteLoadingProps {
  title: string;
  description: string;
  summaryCards?: number;
  rows?: number;
}

export function RouteLoading({
  title,
  description,
  summaryCards = 3,
  rows = 5
}: RouteLoadingProps) {
  return (
    <div style={{ display: "grid", gap: 18 }}>
      <div style={{ display: "grid", gap: 10 }}>
        <Skeleton style={{ height: 18, width: 180 }} />
        <Skeleton style={{ height: 40, width: 280, maxWidth: "100%" }} />
        <Skeleton style={{ height: 14, width: 420, maxWidth: "100%" }} />
      </div>

      <div
        style={{
          display: "grid",
          gap: 14,
          gridTemplateColumns: `repeat(${summaryCards}, minmax(0, 1fr))`
        }}
      >
        {Array.from({ length: summaryCards }).map((_, index) => (
          <Skeleton key={index} style={{ height: 108, borderRadius: 18 }} />
        ))}
      </div>

      <Card>
        <CardHeader title={title} description={description} />
        <CardBody>
          <div style={{ display: "grid", gap: 12 }}>
            {Array.from({ length: rows }).map((_, index) => (
              <Skeleton key={index} style={{ height: 56, borderRadius: 14 }} />
            ))}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}
