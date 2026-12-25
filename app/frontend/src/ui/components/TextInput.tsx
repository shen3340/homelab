import type { InputHTMLAttributes } from "react";

type TextInputProps = InputHTMLAttributes<HTMLInputElement>;

export function TextInput({ className = "", ...props }: TextInputProps) {
  return (
    <input
      className={`min-h-[42px] w-full rounded-lg border border-border bg-surface px-[13px] text-[13px] text-foreground outline-offset-[3px] placeholder:text-muted focus-visible:outline-2 focus-visible:outline-accent ${className}`.trim()}
      {...props}
    />
  );
}
