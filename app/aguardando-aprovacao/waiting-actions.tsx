"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./waiting.module.css";

export function WaitingActions() {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const [loading, setLoading] = useState(false);

  async function handleSignOut() {
    setLoading(true);
    if (supabase) {
      await supabase.auth.signOut();
    }
    router.push("/login");
    router.refresh();
    setLoading(false);
  }

  return (
    <div className={styles.actions}>
      <Button type="button" variant="secondary" onClick={() => router.refresh()}>
        Atualizar status
      </Button>
      <Button type="button" onClick={handleSignOut} disabled={loading}>
        {loading ? "Saindo..." : "Sair"}
      </Button>
    </div>
  );
}
