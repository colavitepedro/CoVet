import { Skeleton } from "@/components/ui";
import styles from "./dashboard.module.css";

export default function DashboardLoading() {
  return (
    <div className={styles.grid}>
      <div style={{ display: "grid", gap: 10 }}>
        <Skeleton style={{ height: 18, width: 150 }} />
        <Skeleton style={{ height: 38, width: 280 }} />
        <Skeleton style={{ height: 14, width: 420, maxWidth: "100%" }} />
      </div>

      <section className={styles.kpiGrid}>
        {Array.from({ length: 4 }).map((_, index) => (
          <Skeleton key={index} style={{ height: 132, borderRadius: 18 }} />
        ))}
      </section>

      <Skeleton style={{ height: 420, borderRadius: 24 }} />
      <Skeleton style={{ height: 220, borderRadius: 24 }} />
    </div>
  );
}
