import { ReactNode } from "react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="ui-empty">
      <div className="ui-empty-mark" aria-hidden="true" />
      <h4>{title}</h4>
      <p>{description}</p>
      {action ? <div className="ui-empty-action">{action}</div> : null}
    </div>
  );
}
