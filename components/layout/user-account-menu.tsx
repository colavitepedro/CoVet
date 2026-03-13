"use client";

import { ChevronDown } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo } from "react";
import { Dropdown } from "@/components/ui/dropdown";
import { createSupabaseBrowserClient } from "@/lib/supabase/browser";
import styles from "./app-shell.module.css";

interface UserAccountMenuProps {
  userEmail: string;
  userDisplayName: string;
}

function buildInitials(value: string) {
  const normalized = value.includes("@") ? value.split("@")[0] ?? "U" : value;
  const compact = normalized.replace(/[^a-zA-Z]/g, "").slice(0, 2).toUpperCase();
  return compact || "US";
}

export function UserAccountMenu({ userEmail, userDisplayName }: UserAccountMenuProps) {
  const router = useRouter();
  const supabase = useMemo(() => createSupabaseBrowserClient(), []);
  const initials = useMemo(
    () => buildInitials(userDisplayName || userEmail),
    [userDisplayName, userEmail]
  );

  useEffect(() => {
    router.prefetch("/meu-perfil");
  }, [router]);

  const userMenuItems = useMemo(
    () => [
      { id: "perfil", label: "Meu perfil", onSelect: () => router.push("/meu-perfil") },
      { id: "seguranca", label: "Segurança", onSelect: () => router.push("/meu-perfil#seguranca") },
      {
        id: "sair",
        label: "Sair",
        onSelect: async () => {
          if (supabase) {
            await supabase.auth.signOut();
          }
          router.push("/login");
          router.refresh();
        }
      }
    ],
    [router, supabase]
  );

  return (
    <Dropdown
      mobileFullWidth
      trigger={
        <span className={styles.avatarButton}>
          {initials} <ChevronDown size={15} />
        </span>
      }
      items={userMenuItems}
    />
  );
}
