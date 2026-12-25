import type { HTMLAttributes, ReactNode } from "react";

type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  children: ReactNode;
  tone?: "neutral" | "success" | "danger";
};

export function Badge({ children, className = "", tone = "neutral", ...props }: BadgeProps) {
  const toneClass =
    tone === "success"
      ? "border-[color-mix(in_srgb,var(--success)_35%,var(--border))] text-success"
      : tone === "danger"
        ? "border-[color-mix(in_srgb,var(--danger)_35%,var(--border))] text-danger"
        : "text-muted";

  return (
    <span
      className={`inline-flex items-center rounded-full border border-border px-2 py-1 text-[10px] font-semibold tracking-[0.4px] text-center uppercase ${toneClass} ${className}`.trim()}
      {...props}
    >
      {children}
    </span>
  );
}
