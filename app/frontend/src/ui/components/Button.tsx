import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  children: ReactNode;
  variant?: "primary" | "secondary" | "ghost";
};

export function Button({
  children,
  className = "",
  variant = "secondary",
  type = "button",
  ...props
}: ButtonProps) {
  const variantClass =
    variant === "primary"
      ? "border-accent bg-accent text-white hover:brightness-95"
      : variant === "ghost"
        ? "border-transparent bg-transparent text-muted hover:bg-surface hover:text-foreground"
        : "border-border bg-surface text-foreground hover:border-accent";

  return (
    <button
      className={`inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${variantClass} ${className}`.trim()}
      type={type}
      {...props}
    >
      {children}
    </button>
  );
}
