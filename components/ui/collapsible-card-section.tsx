"use client";

import { ReactNode, useEffect, useId, useMemo, useState } from "react";
import { ChevronDown, ChevronRight } from "lucide-react";
import { Card, CardBody, CardHeader } from "./card";
import { Button } from "./button";
import { cn } from "@/lib/cn";

interface CollapsibleCardSectionProps {
  title: string;
  description?: string;
  actions?: ReactNode;
  children: ReactNode;
  storageKey?: string;
  defaultCollapsed?: boolean;
  className?: string;
  headerClassName?: string;
  bodyClassName?: string;
}

export function CollapsibleCardSection({
  title,
  description,
  actions,
  children,
  storageKey,
  defaultCollapsed = false,
  className,
  headerClassName,
  bodyClassName
}: CollapsibleCardSectionProps) {
  const generatedId = useId();
  const bodyId = useMemo(() => `collapsible-card-${generatedId}`, [generatedId]);
  const [collapsed, setCollapsed] = useState(defaultCollapsed);

  useEffect(() => {
    if (!storageKey || typeof window === "undefined") return;
    const savedState = window.localStorage.getItem(storageKey);
    if (savedState === "collapsed") {
      setCollapsed(true);
      return;
    }
    if (savedState === "expanded") {
      setCollapsed(false);
    }
  }, [storageKey]);

  function toggleCollapsed() {
    setCollapsed((currentValue) => {
      const nextValue = !currentValue;
      if (storageKey && typeof window !== "undefined") {
        window.localStorage.setItem(storageKey, nextValue ? "collapsed" : "expanded");
      }
      return nextValue;
    });
  }

  return (
    <Card className={cn(collapsed && "ui-card-collapsed", className)}>
      <CardHeader
        title={title}
        description={description}
        className={headerClassName}
        actions={
          <div className="ui-card-header-actions">
            {actions}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="ui-card-toggle"
              aria-expanded={!collapsed}
              aria-controls={bodyId}
              aria-label={collapsed ? `Expandir ${title}` : `Recolher ${title}`}
              title={collapsed ? `Expandir ${title}` : `Recolher ${title}`}
              onClick={toggleCollapsed}
            >
              {collapsed ? <ChevronRight size={16} /> : <ChevronDown size={16} />}
            </Button>
          </div>
        }
      />
      {!collapsed ? (
        <CardBody id={bodyId} className={bodyClassName}>
          {children}
        </CardBody>
      ) : null}
    </Card>
  );
}
