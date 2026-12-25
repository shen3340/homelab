import type { HTMLAttributes, ReactNode } from "react";

type CardProps = HTMLAttributes<HTMLElement> & { children: ReactNode };

export function Card({ children, className = "", ...props }: CardProps) {
  return (
    <article
      className={`min-w-0 rounded-[11px] border border-border bg-surface ${className}`.trim()}
      {...props}
    >
      {children}
    </article>
  );
}
