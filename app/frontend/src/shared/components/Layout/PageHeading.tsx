import type { ReactNode } from "react";

export function PageHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return (
    <div className="mb-[22px]">
      <h2 className="m-0 text-[clamp(24px,3vw,32px)] font-bold tracking-[-0.8px]">{title}</h2>
      {subtitle && <p className="mt-[7px] mb-0 text-sm text-muted">{subtitle}</p>}
    </div>
  );
}
