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
  const roleName = firstRelationItem(membership?.roles ?? null)?.name ?? "Funcionario";
  const clinicName = firstRelationItem(membership?.clinics ?? null)?.name ?? "clinica";
  const requestedAt = formatDate(membership?.created_at ?? null);

  const statusLabel = status === "revoked" ? "Acesso revogado" : "Aguardando aprovacao";
  const statusVariant = status === "revoked" ? "red" : "orange";

  const message =
    status === "revoked"
      ? "Seu acesso foi revogado. Fale com o administrador para solicitar uma nova liberacao."
      : "Seu cadastro foi recebido e esta pendente de aprovacao do administrador.";

  return (
    <main className={styles.page}>
      <Card className={styles.card}>
        <CardHeader
          title="Solicitacao de acesso"
          description="Sua conta existe, mas ainda nao foi liberada para uso do sistema."
          actions={<Badge variant={statusVariant}>{statusLabel}</Badge>}
        />
        <CardBody className={styles.body}>
          <section className={styles.statusPanel} aria-label="Resumo do status">
            <p className={styles.statusEyebrow}>Status atual</p>
            <strong className={styles.statusTitle}>{statusLabel}</strong>
            <p className={styles.statusText}>{message}</p>
          </section>
          <div className={styles.metaGrid}>
            <div className={styles.item}>
              <span className={styles.label}>E-mail</span>
              <strong>{user.email ?? "usuario@covet.local"}</strong>
            </div>
            <div className={styles.item}>
              <span className={styles.label}>Papel solicitado</span>
              <strong>{roleName}</strong>
            </div>
            <div className={styles.item}>
              <span className={styles.label}>Clinica</span>
              <strong>{clinicName}</strong>
            </div>
            <div className={styles.item}>
              <span className={styles.label}>Data da solicitacao</span>
              <strong>{requestedAt}</strong>
            </div>
          </div>
          <p className={styles.message}>
            Assim que o administrador liberar o acesso, esta conta sera redirecionada normalmente para o sistema.
          </p>
          <WaitingActions />
        </CardBody>
      </Card>
    </main>
  );
}
