import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { getSite, getStatuses } from "@/features/home/api/homeApi";
import type { Service } from "@/shared/api/types";
import { PageHeading } from "@/shared/components/Layout/PageHeading";
import { Badge, TextInput } from "@/ui";

const skeletonKeys = [
  "skeleton-1",
  "skeleton-2",
  "skeleton-3",
  "skeleton-4",
  "skeleton-5",
  "skeleton-6",
];

export function HomePage() {
  const [search, setSearch] = useState("");
  const site = useQuery({ queryKey: ["site"], queryFn: ({ signal }) => getSite(signal) });
  const status = useQuery({
    queryKey: ["service-status"],
    queryFn: ({ signal }) => getStatuses(signal),
    refetchInterval: 60_000,
  });
  const services = site.data?.services ?? [];
  const term = search.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      services.filter(
        (service) =>
          !term ||
          [service.name, service.description, service.category, service.access]
            .join(" ")
            .toLowerCase()
            .includes(term),
      ),
    [services, term],
  );
  const publicServices = filtered
    .filter((service) => service.access === "public")
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const privateServices = filtered
    .filter((service) => service.access === "private")
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const monitors = status.data?.monitors ?? {};
  const online = Object.values(monitors).filter((item) => item.status === "up").length;
  const offline = Object.values(monitors).filter((item) => item.status === "down").length;

  return (
    <div>
      <section className="border-b border-border py-14 sm:py-[76px] sm:pb-[68px]">
        <h1 className="mt-[22px] mb-4 text-[clamp(42px,6.5vw,76px)] leading-[1.03] font-extrabold tracking-[-3.5px] max-sm:tracking-[-2px]">
          Projects, services,
          <br />
          <span className="text-muted">and everything in between.</span>
        </h1>
        <p className="m-0 max-w-[600px] text-[15px] leading-[1.7] text-muted">
          {site.data?.site.tagline ?? "Personal projects, services, and infrastructure."}
        </p>
        <div className="mt-10 flex gap-9 max-sm:gap-[22px]">
          <div className="flex flex-col gap-[5px]">
            <span className="font-mono text-[10px] tracking-[1px] text-muted">SERVICES</span>
            <strong className="font-mono text-2xl font-semibold max-sm:text-xl">
              {String(services.length).padStart(2, "0")}
            </strong>
          </div>
          <div className="flex flex-col gap-[5px]">
            <span className="font-mono text-[10px] tracking-[1px] text-muted">ONLINE</span>
            <strong className="font-mono text-2xl font-semibold text-success max-sm:text-xl">
              {status.data?.available ? String(online).padStart(2, "0") : "—"}
            </strong>
          </div>
          <div className="flex flex-col gap-[5px]">
            <span className="font-mono text-[10px] tracking-[1px] text-muted">ISSUES</span>
            <strong
              className={`font-mono text-2xl font-semibold max-sm:text-xl ${offline ? "text-danger" : ""}`}
            >
              {status.data?.available ? String(offline).padStart(2, "0") : "—"}
            </strong>
          </div>
        </div>
      </section>

      <section className="pt-[38px]">
        <PageHeading
          title="Services"
          subtitle="Browse public services and private tools running on my homelab."
        />
        <div className="mb-7 grid gap-3.5">
          <TextInput
            className="max-w-[440px]"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search services…"
            aria-label="Search services"
          />
        </div>
        {site.isError && (
          <div className="rounded-xl border border-danger p-7 text-center text-danger">
            Unable to load service directory. Check backend connection.
          </div>
        )}
        {site.isPending ? (
          <div className="grid grid-cols-1 gap-3 min-[621px]:grid-cols-2 min-[1001px]:grid-cols-3">
            {skeletonKeys.map((key) => (
              <div
                className="min-h-[184px] animate-pulse rounded-[11px] border border-border bg-surface-raised"
                key={key}
              />
            ))}
          </div>
        ) : (
          <div className="grid gap-[34px]">
            {publicServices.length > 0 && (
              <ServiceSection
                title="Public"
                subtitle="Available without connecting to the personal VPN."
                services={publicServices}
                monitors={monitors}
              />
            )}
            {privateServices.length > 0 && (
              <ServiceSection
                title="Private"
                subtitle="These services require connection to the personal VPN (Tailscale). Links are visible here, but will not work unless you are connected to the Tailnet."
                services={privateServices}
                monitors={monitors}
                isPrivate
              />
            )}
            {term && filtered.length === 0 && (
              <div className="rounded-xl border border-dashed border-border p-7 text-center text-muted">
                No services match your search.
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}

function ServiceSection({
  title,
  subtitle,
  services,
  monitors,
  isPrivate = false,
}: {
  title: string;
  subtitle: string;
  services: Service[];
  monitors: Record<string, { status: string }>;
  isPrivate?: boolean;
}) {
  const groups = useMemo(() => {
    const categories = Array.from(new Set(services.map((service) => service.category))).sort(
      (a, b) => a.localeCompare(b),
    );
    return categories.map((category) => ({
      category,
      services: services
        .filter((service) => service.category === category)
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" })),
    }));
  }, [services]);

  return (
    <section
      className={`min-w-0 rounded-[14px] border border-border bg-surface p-4 sm:p-6 ${isPrivate ? "border-dashed" : ""}`}
    >
      <div className="mb-5 flex items-start justify-between gap-5">
        <div>
          <h2 className="my-[7px] mb-[5px] flex items-center gap-2.5 text-[23px] font-semibold tracking-[-0.5px] max-sm:text-[21px]">
            {title}
          </h2>
          <p className="m-0 max-w-[760px] text-[13px] leading-[1.6] text-muted">{subtitle}</p>
        </div>
      </div>
      <div className="grid gap-3">
        {groups.map((group) => (
          <details
            className="group min-w-0 overflow-hidden rounded-[10px] border border-border"
            key={group.category}
            open
          >
            <summary className="relative flex cursor-pointer list-none items-center gap-3 bg-surface-raised px-[15px] py-3 text-[13px] font-bold text-foreground marker:hidden before:h-[7px] before:w-[7px] before:shrink-0 before:rotate-[-45deg] before:border-r-[1.5px] before:border-b-[1.5px] before:border-muted before:transition-transform group-open:before:rotate-45 [&::-webkit-details-marker]:hidden">
              <span className="flex-1">{group.category}</span>
            </summary>
            <div className="grid grid-cols-1 gap-3 p-[9px] min-[621px]:grid-cols-2 sm:p-[13px] min-[1001px]:grid-cols-3">
              {group.services.map((service) => (
                <ServiceCard
                  key={service.id}
                  service={service}
                  monitor={service.monitor_id ? monitors[service.monitor_id] : undefined}
                />
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}

function ServiceCard({ service, monitor }: { service: Service; monitor?: { status: string } }) {
  const content = (
    <>
      <div className="flex items-start justify-between">
        <ServiceLogo service={service} />
        <div className="flex items-center gap-2">
          {monitor && (
            <Badge
              tone={
                monitor.status === "up"
                  ? "success"
                  : monitor.status === "down"
                    ? "danger"
                    : "neutral"
              }
            >
              {monitor.status}
            </Badge>
          )}
          {service.url && (
            <svg
              aria-hidden="true"
              className="size-4 shrink-0 text-muted transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M7 17 17 7M7 7h10v10" />
            </svg>
          )}
        </div>
      </div>
      <div className="mt-[15px]">
        <h3 className="mb-[5px] text-sm font-bold">{service.name}</h3>
        <p className="m-0 text-xs leading-[1.55] text-muted">{service.description}</p>
      </div>
    </>
  );

  const className =
    "group flex min-h-[184px] flex-col rounded-[10px] border border-border bg-surface p-4 text-inherit no-underline transition-[border-color,transform] duration-150 hover:-translate-y-0.5 hover:border-[color-mix(in_srgb,var(--accent)_48%,var(--border))]";

  if (service.url) {
    return (
      <a
        className={`${className} cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-accent`}
        href={service.url}
        target="_blank"
        rel="noreferrer"
        aria-label={`Open ${service.name}`}
      >
        {content}
      </a>
    );
  }

  return <article className={className}>{content}</article>;
}

function ServiceLogo({ service }: { service: Service }) {
  const [failed, setFailed] = useState(false);
  const logoClassName =
    "grid size-10 shrink-0 place-items-center overflow-hidden rounded-[9px] border border-border bg-surface-raised";

  if (!service.logo_url || failed) {
    return (
      <span
        className={`${logoClassName} text-xs font-bold tracking-[-0.4px] text-accent`}
        aria-hidden="true"
      >
        {service.name
          .split(/[-\s]/)
          .map((part) => part[0])
          .join("")
          .slice(0, 2)
          .toUpperCase()}
      </span>
    );
  }

  return (
    <span className={logoClassName}>
      <img
        className="block size-[27px] object-contain"
        src={service.logo_url}
        alt=""
        loading="lazy"
        onError={() => setFailed(true)}
      />
    </span>
  );
}
