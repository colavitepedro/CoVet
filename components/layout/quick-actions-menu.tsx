"use client";

import { CalendarClock, PawPrint, ReceiptText, Scissors, Users2, Zap } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { useViewportMatch } from "@/lib/use-viewport-match";
import type { LucideIcon } from "lucide-react";
import styles from "./app-shell.module.css";

interface QuickAction {
  id: string;
  label: string;
  description: string;
  href: string;
  icon: LucideIcon;
}

interface QuickActionsMenuProps {
  permissions: string[];
}

export function QuickActionsMenu({ permissions }: QuickActionsMenuProps) {
  const router = useRouter();
  const pathname = usePathname();
  const quickActionsRef = useRef<HTMLDivElement | null>(null);
  const [quickActionsOpen, setQuickActionsOpen] = useState(false);
  const isCompactViewport = useViewportMatch(980);

  const quickActions = useMemo(() => {
    const items: QuickAction[] = [];

    if (permissions.includes("agenda.write")) {
      items.push({
        id: "agenda",
        label: "Novo agendamento",
        description: "Abrir a agenda já no fluxo de criação.",
        href: "/agenda?novo=1",
        icon: CalendarClock
      });
      items.push({
        id: "grooming",
        label: "Novo banho e tosa",
        description: "Criar um atendimento de banho e tosa com data e horário.",
        href: "/banho-e-tosa?novo=1",
        icon: Scissors
      });
    }

    if (permissions.includes("customers.write")) {
      items.push({
        id: "customer",
        label: "Clientes",
        description: "Abrir a carteira de clientes para cadastrar ou editar.",
        href: "/clientes",
        icon: Users2
      });
    }

    if (permissions.includes("pets.write")) {
      items.push({
        id: "pet",
        label: "Pets",
        description: "Abrir o cadastro de pets e vínculos com tutor.",
        href: "/pets",
        icon: PawPrint
      });
    }

    if (permissions.includes("quotes.write")) {
      items.push({
        id: "quote",
        label: "Novo orçamento",
        description: "Ir direto para a aba de criação de rascunho.",
        href: "/orcamentos?tab=criar",
        icon: ReceiptText
      });
    }

    return items;
  }, [permissions]);

  useEffect(() => {
    setQuickActionsOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!quickActionsOpen) {
      return undefined;
    }

    function handleOutsideClick(event: MouseEvent) {
      const target = event.target as Node;
      if (!quickActionsRef.current?.contains(target)) {
        setQuickActionsOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setQuickActionsOpen(false);
      }
    }

    window.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      window.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [quickActionsOpen]);

  useEffect(() => {
    if (!quickActionsOpen) {
      return;
    }

    quickActions.forEach((action) => {
      router.prefetch(action.href);
    });
  }, [quickActions, quickActionsOpen, router]);

  function handleRouteChange(href: string) {
    setQuickActionsOpen(false);
    router.push(href);
  }

  return (
    <div className={styles.iconButtonWrap} ref={quickActionsRef}>
      <button
        type="button"
        className={cn(styles.topbarIcon, quickActionsOpen && styles.topbarIconActive)}
        aria-label="Ações rápidas"
        aria-expanded={quickActionsOpen}
        onClick={() => setQuickActionsOpen((prev) => !prev)}
      >
        <Zap size={16} />
      </button>

      {quickActionsOpen ? (
        <>
          {isCompactViewport ? (
            <button
              type="button"
              className={styles.topbarPanelBackdrop}
              aria-label="Fechar ações rápidas"
              onClick={() => setQuickActionsOpen(false)}
            />
          ) : null}

          <div className={styles.panelSurface}>
            <div className={styles.panelHeader}>
              <strong>Ações rápidas</strong>
              <span>Atalhos para os fluxos mais usados.</span>
            </div>

            <div className={styles.quickActionsGrid}>
              {quickActions.length > 0 ? (
                quickActions.map((action) => {
                  const Icon = action.icon;
                  return (
                    <button
                      key={action.id}
                      type="button"
                      className={styles.quickActionButton}
                      data-prefetch-href={action.href}
                      onClick={() => handleRouteChange(action.href)}
                    >
                      <span className={styles.quickActionIcon}>
                        <Icon size={16} />
                      </span>
                      <span className={styles.quickActionTitle}>{action.label}</span>
                      <span className={styles.quickActionDescription}>{action.description}</span>
                    </button>
                  );
                })
              ) : (
                <div className={styles.panelEmpty}>
                  <span>Não há ações rápidas liberadas para o seu perfil.</span>
                </div>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
