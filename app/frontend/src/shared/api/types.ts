export type Service = {
  id: string;
  name: string;
  description: string;
  category: string;
  access: "public" | "private";
  logo_url: string | null;
  url: string | null;
  monitor_id: string | null;
};
export type SitePayload = { site: { name: string; tagline: string }; services: Service[] };
export type MonitorStatus = {
  status: "up" | "down" | "pending" | "unknown";
  response_time: number | null;
  uptime_24h: number | null;
};
export type StatusPayload = { available: boolean; monitors: Record<string, MonitorStatus> };
export type PrivateAccessPayload = { tailnet: true };
