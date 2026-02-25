import { ReactNode } from "react";

interface TooltipProps {
  content: string;
  children: ReactNode;
}

export function Tooltip({ content, children }: TooltipProps) {
  return (
    <span className="ui-tooltip-wrap">
      {children}
      <span role="tooltip" className="ui-tooltip-bubble">
        {content}
      </span>
    </span>
  );
}
