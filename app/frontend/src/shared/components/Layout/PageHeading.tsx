import type { ReactNode } from "react";

export function PageHeading({ title, subtitle }: { title: string; subtitle?: ReactNode }) {
  return <div className="page-heading"><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>;
}
