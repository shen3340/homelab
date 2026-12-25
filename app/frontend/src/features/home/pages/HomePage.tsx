import { useQuery } from "@tanstack/react-query";
import {
  Activity, ArrowUpRight, AudioLines, Bell, BookOpen, Bot, Brain, BrainCircuit, Clapperboard,
  Container, Database, FileText, Film, Headphones, House, ListChecks, Lock, MessageCircle,
  Radio, Search, Server, Terminal, Tv, Workflow, type LucideIcon,
} from "lucide-react";
import { useMemo, useState } from "react";

import { getSite, getStatuses } from "@/features/home/api/homeApi";
import { PageHeading } from "@/shared/components/Layout/PageHeading";
import type { Service } from "@/shared/api/types";
import { Badge, Card, TextInput } from "@/ui";

const skeletonKeys = ["skeleton-1", "skeleton-2", "skeleton-3", "skeleton-4", "skeleton-5", "skeleton-6"];

const iconMap: Record<string, LucideIcon> = {
  activity: Activity, "audio-lines": AudioLines, bell: Bell, "book-open": BookOpen,
  bot: Bot, brain: Brain, "brain-circuit": BrainCircuit, clapperboard: Clapperboard,
  container: Container, database: Database, "file-text": FileText, film: Film,
  headphones: Headphones, house: House, "list-checks": ListChecks, lock: Lock,
  "message-circle": MessageCircle, radio: Radio, search: Search, server: Server,
  terminal: Terminal, tv: Tv, workflow: Workflow, music: AudioLines,
};

export function HomePage() {
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const site = useQuery({ queryKey: ["site"], queryFn: ({ signal }) => getSite(signal) });
  const status = useQuery({ queryKey: ["service-status"], queryFn: ({ signal }) => getStatuses(signal), refetchInterval: 60_000 });
  const services = site.data?.services ?? [];
  const categories = useMemo(() => ["All", ...Array.from(new Set(services.map((service) => service.category))).sort()], [services]);
  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return services.filter((service) => (category === "All" || service.category === category) &&
      (!term || [service.name, service.description, service.category].join(" ").toLowerCase().includes(term)));
  }, [services, category, search]);
  const monitors = status.data?.monitors ?? {};
  const online = Object.values(monitors).filter((item) => item.status === "up").length;
  const offline = Object.values(monitors).filter((item) => item.status === "down").length;

  return (
    <div className="home-page">
      <section className="hero-section">
        <div className="eyebrow"><span /> PERSONAL SITE & HOMELAB</div>
        <h1>Projects, services,<br /><span>and everything in between.</span></h1>
        <p>{site.data?.site.tagline ?? "Personal projects, services, and infrastructure."}</p>
        <div className="hero-stats">
          <div><span>PUBLIC SERVICES</span><strong>{String(services.length).padStart(2, "0")}</strong></div>
          <div><span>ONLINE</span><strong className="text-success">{status.data?.available ? String(online).padStart(2, "0") : "—"}</strong></div>
          <div><span>ISSUES</span><strong className={offline ? "text-danger" : ""}>{status.data?.available ? String(offline).padStart(2, "0") : "—"}</strong></div>
        </div>
      </section>
      <section className="services-section">
        <div className="section-title-row"><PageHeading title="Services" subtitle="Third-party applications running on my homelab." /><span className="result-count">{filtered.length} / {services.length}</span></div>
        <div className="service-toolbar">
          <TextInput value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search services…" aria-label="Search services" />
          <fieldset className="category-filters" aria-label="Filter services">
            {categories.map((item) => <button key={item} type="button" className={category === item ? "filter-button active" : "filter-button"} onClick={() => setCategory(item)}>{item}</button>)}
          </fieldset>
        </div>
        {site.isError && <div className="page-state error-state">Unable to load service directory. Check backend connection.</div>}
        {site.isPending ? <div className="service-grid">{skeletonKeys.map((key) => <div className="service-skeleton" key={key} />)}</div> :
          filtered.length === 0 ? <div className="page-state">No services match current filters.</div> :
          <div className="service-grid">{filtered.map((service) => <ServiceCard key={service.id} service={service} monitor={service.monitor_id ? monitors[service.monitor_id] : undefined} />)}</div>}
      </section>
    </div>
  );
}

function ServiceCard({ service, monitor }: { service: Service; monitor?: { status: string } }) {
  const Icon = iconMap[service.icon] ?? Server;
  return (
    <Card className="service-card">
      <div className="service-card-top"><span className="service-icon"><Icon size={20} strokeWidth={1.8} /></span>
        {monitor ? <Badge tone={monitor.status === "up" ? "success" : monitor.status === "down" ? "danger" : "neutral"}>{monitor.status}</Badge> : <span className="service-category">{service.category}</span>}
      </div>
      <div className="service-card-content"><h3>{service.name}</h3><p>{service.description}</p></div>
      <div className="service-card-footer">
        {service.url ? <a href={service.url} target="_blank" rel="noreferrer">Open service <ArrowUpRight size={14} /></a> : <span className="url-missing">URL not configured</span>}
        {service.docs_url && <a className="docs-link" href={service.docs_url} target="_blank" rel="noreferrer" aria-label={`${service.name} documentation`}><BookOpen size={15} /></a>}
      </div>
    </Card>
  );
}
