import { redirect } from "next/navigation";
import { Badge, Card, CardBody, CardHeader } from "@/components/ui";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { WaitingActions } from "./waiting-actions";
import styles from "./waiting.module.css";

type MembershipStatus = "invited" | "active" | "revoked";
type SupabaseRelation<T> = T | T[] | null;

interface MembershipRow {
  status: MembershipStatus;
  created_at: string;
  revoked_at: string | null;
  clinics: SupabaseRelation<{ name: string | null }>;
  roles: SupabaseRelation<{ name: string | null }>;
}

function firstRelationItem<T>(value: SupabaseRelation<T>) {
  if (!value) return null;
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }
  return value;
}

function formatDate(value: string | null) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "-";
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "medium",
    timeStyle: "short"
  }).format(date);
}

export default async function WaitingApprovalPage() {
  const supabase = createSupabaseServerClient();
  const {
    data: { user }
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: membershipData } = await supabase
    .from("clinic_memberships")
    .select("status, created_at, revoked_at, clinics(name), roles(name)")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  const membership = membershipData as MembershipRow | null;

  if (membership?.status === "active") {
    redirect("/dashboard");
  }

  const status: MembershipStatus = membership?.status ?? "invited";
  const roleName =
    firstRelationItem(membership?.roles ?? null)?.name ?? "Funcion\u00e1rio";
  const clinicName = firstRelationItem(membership?.clinics ?? null)?.name ?? "empresa";
  const requestedAt = formatDate(membership?.created_at ?? null);

  const statusLabel =
    status === "revoked" ? "Acesso revogado" : "Aguardando aprova\u00e7\u00e3o";

  const statusVariant = status === "revoked" ? "red" : "orange";

  const message =
    status === "revoked"
      ? "Seu acesso foi revogado. Fale com o administrador para solicitar uma nova libera\u00e7\u00e3o."
      : "Seu cadastro foi recebido e est\u00e1 pendente de aprova\u00e7\u00e3o do administrador.";

  return (
    <main className={styles.page}>
      <Card className={styles.card}>
        <CardHeader
          title="Solicita\u00e7\u00e3o de acesso"
          description="Sua conta existe, mas ainda n\u00e3o foi liberada para uso do sistema."
          actions={<Badge variant={statusVariant}>{statusLabel}</Badge>}
        />
        <CardBody className={styles.body}>
          <div className={styles.item}>
            <span className={styles.label}>E-mail</span>
            <strong>{user.email ?? "usuario@covet.local"}</strong>
          </div>
          <div className={styles.item}>
            <span className={styles.label}>Papel solicitado</span>
            <strong>{roleName}</strong>
          </div>
          <div className={styles.item}>
            <span className={styles.label}>Empresa</span>
            <strong>{clinicName}</strong>
          </div>
          <div className={styles.item}>
            <span className={styles.label}>Data da solicita\u00e7\u00e3o</span>
            <strong>{requestedAt}</strong>
          </div>
          <p className={styles.message}>{message}</p>
          <WaitingActions />
        </CardBody>
      </Card>
    </main>
  );
}
