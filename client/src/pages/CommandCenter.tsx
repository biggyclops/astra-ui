import { useMemo } from "react";
import { Link } from "wouter";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity, ArrowUpRight, Bot, CheckCircle2, CircleAlert, Clock3, Cpu,
  Database, HardDrive, Network, RefreshCw, Server, ShieldCheck, WifiOff,
} from "lucide-react";
import { useRunHealthCheck } from "@/hooks/use-astra";

type FleetNode = {
  name: string;
  type: string;
  status: "online" | "offline" | "unknown";
  cpu: number | null;
  mem: number | null;
  disk: string | null;
  docker: number | null;
  latencyMs: number | null;
  servicesUp: number;
  servicesTotal: number;
  reason?: string;
};
type StatusPayload = { nodes: FleetNode[]; checkedAt: string };
type Job = { id: number; title: string; type: string; node: string; status: string; progress: number; updatedAt: string };

function useFleetStatus() {
  return useQuery<StatusPayload>({
    queryKey: ["/api/status"],
    queryFn: async () => {
      const response = await fetch("/api/status", { credentials: "include" });
      if (!response.ok) throw new Error(`Fleet status returned ${response.status}`);
      return response.json();
    },
    refetchInterval: 10000,
    retry: false,
  });
}

function useRecentJobs() {
  return useQuery<Job[]>({
    queryKey: ["/api/jobs"],
    queryFn: async () => {
      const response = await fetch("/api/jobs", { credentials: "include" });
      if (!response.ok) throw new Error(`Task queue returned ${response.status}`);
      return response.json();
    },
    refetchInterval: 5000,
    retry: false,
  });
}

function StatusDot({ status }: { status: string }) {
  const tone = status === "online" ? "bg-emerald-400" : status === "offline" ? "bg-rose-400" : "bg-amber-300";
  return <span className={`inline-block h-2 w-2 rounded-full ${tone} shadow-[0_0_10px_currentColor]`} />;
}

function Metric({ label, value, icon: Icon }: { label: string; value: string; icon: typeof Cpu }) {
  return (
    <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] p-3">
      <div className="mb-2 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-500"><Icon size={13} />{label}</div>
      <div className="text-lg font-semibold tracking-tight text-slate-100">{value}</div>
    </div>
  );
}

function NodeCard({ node, primary = false }: { node: FleetNode; primary?: boolean }) {
  const status = node.status || "unknown";
  return (
    <article className={`rounded-2xl border p-5 ${primary ? "border-cyan-400/30 bg-cyan-400/[0.045]" : "border-white/[0.08] bg-[#0b1421]/85"}`}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className={`rounded-xl p-3 ${primary ? "bg-cyan-400/10 text-cyan-200" : "bg-white/[0.05] text-slate-300"}`}><Server size={20} /></div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-white">{node.name}</h3>
              {primary && <span className="rounded-full border border-cyan-300/25 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-cyan-200">Primary compute</span>}
            </div>
            <p className="mt-1 text-xs text-slate-500">{node.type || "Compute node"}</p>
          </div>
        </div>
        <span className="inline-flex items-center gap-2 rounded-full border border-white/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-slate-300"><StatusDot status={status} />{status}</span>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Metric label="CPU" value={node.cpu == null ? "—" : `${node.cpu}%`} icon={Cpu} />
        <Metric label="Memory" value={node.mem == null ? "—" : `${node.mem}%`} icon={Activity} />
        <Metric label="Disk" value={node.disk || "—"} icon={HardDrive} />
        <Metric label="Services" value={node.servicesTotal ? `${node.servicesUp}/${node.servicesTotal}` : "Not probed"} icon={Database} />
      </div>
      {node.reason && status !== "online" && <p className="mt-3 text-xs text-amber-200/75">{node.reason}</p>}
    </article>
  );
}

export default function CommandCenter() {
  const queryClient = useQueryClient();
  const fleet = useFleetStatus();
  const jobs = useRecentJobs();
  const refresh = useRunHealthCheck();
  const nodes = fleet.data?.nodes ?? [];
  const sortedNodes = useMemo(() => [...nodes].sort((a, b) => {
    const order = ["Atlas", "Mini-Beast", "Hades", "Hermes", "Talos", "Chronos", "Kratos"];
    return order.indexOf(a.name) - order.indexOf(b.name);
  }), [nodes]);
  const online = nodes.filter((node) => node.status === "online").length;
  const activeJobs = (jobs.data ?? []).filter((job) => ["queued", "running"].includes(job.status)).length;
  const primary = nodes.find((node) => node.name === "Atlas");
  const lastChecked = fleet.data?.checkedAt ? new Date(fleet.data.checkedAt).toLocaleString() : "Awaiting first check";

  async function refreshAll() {
    await Promise.all([
      refresh.mutateAsync().catch(() => undefined),
      queryClient.invalidateQueries({ queryKey: ["/api/jobs"] }),
    ]);
  }

  return (
    <div className="min-h-screen bg-[#060b13] px-5 pb-12 pt-8 text-slate-100 md:px-8">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.28em] text-cyan-300/80"><span className="h-px w-7 bg-cyan-300/60" />Astra · On-prem operations</div>
            <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">Command Center</h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-400">A live view of your private compute fleet, workloads and system health.</p>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-right text-xs text-slate-500 sm:block">Last check<br /><span className="text-slate-300">{lastChecked}</span></span>
            <button onClick={refreshAll} disabled={refresh.isPending} className="inline-flex items-center gap-2 rounded-xl border border-cyan-300/25 bg-cyan-300/10 px-4 py-2.5 text-sm font-semibold text-cyan-100 transition hover:bg-cyan-300/15 disabled:opacity-50">
              <RefreshCw size={15} className={refresh.isPending ? "animate-spin" : ""} />Refresh fleet
            </button>
          </div>
        </header>

        {(fleet.isError || jobs.isError) && <div className="mb-5 flex items-center gap-2 rounded-xl border border-rose-400/20 bg-rose-400/[0.06] px-4 py-3 text-sm text-rose-200"><CircleAlert size={16} />{fleet.error?.message || jobs.error?.message || "A live service could not be reached."}</div>}

        <section className="mb-7 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5"><div className="mb-3 flex items-center justify-between text-xs text-slate-500"><span>Fleet availability</span><Network size={16} /></div><div className="text-3xl font-semibold text-white">{fleet.isLoading ? "—" : `${online}/${nodes.length}`}</div><div className="mt-2 text-xs text-slate-500">Nodes reporting online</div></div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5"><div className="mb-3 flex items-center justify-between text-xs text-slate-500"><span>Active workloads</span><Activity size={16} /></div><div className="text-3xl font-semibold text-white">{jobs.isLoading ? "—" : activeJobs}</div><div className="mt-2 text-xs text-slate-500">Queued or running tasks</div></div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5"><div className="mb-3 flex items-center justify-between text-xs text-slate-500"><span>Primary compute</span><Cpu size={16} /></div><div className="text-2xl font-semibold text-white">Atlas</div><div className="mt-2 inline-flex items-center gap-2 text-xs text-slate-400"><StatusDot status={primary?.status || "unknown"} />{primary?.status || "Waiting for telemetry"}</div></div>
          <div className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5"><div className="mb-3 flex items-center justify-between text-xs text-slate-500"><span>Control plane</span><ShieldCheck size={16} /></div><div className="text-2xl font-semibold text-white">Protected</div><div className="mt-2 text-xs text-slate-500">Existing Astra session gate</div></div>
        </section>

        <section className="mb-8">
          <div className="mb-4 flex items-center justify-between"><div><h2 className="text-lg font-semibold text-white">Compute fleet</h2><p className="mt-1 text-xs text-slate-500">Telemetry from the existing Astra status service · refreshes every 10 seconds</p></div><span className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-widest text-emerald-300"><span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />Live polling</span></div>
          {fleet.isLoading && nodes.length === 0 ? <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-sm text-slate-400">Connecting to fleet telemetry…</div> : nodes.length ? <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">{sortedNodes.map((node) => <NodeCard key={node.name} node={node} primary={node.name === "Atlas"} />)}</div> : <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-8 text-sm text-slate-400">No node telemetry has been returned yet.</div>}
        </section>

        <div className="grid gap-5 xl:grid-cols-[1.35fr_0.9fr]">
          <section className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5">
            <div className="mb-4 flex items-center justify-between"><div><h2 className="font-semibold text-white">Task orchestrator</h2><p className="mt-1 text-xs text-slate-500">Current queue from Astra’s jobs API</p></div><Link href="/jobs" className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-200 hover:text-cyan-100">Open jobs <ArrowUpRight size={14} /></Link></div>
            {(jobs.data ?? []).length ? <div className="divide-y divide-white/[0.06]">{(jobs.data ?? []).slice(0, 6).map((job) => <div key={job.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><div className="truncate text-sm font-medium text-slate-200">{job.title}</div><div className="mt-1 text-xs text-slate-500">{job.type} · {job.node}</div></div><span className="rounded-full border border-white/10 px-2.5 py-1 text-[10px] uppercase tracking-wider text-slate-300">{job.status}</span></div>)}</div> : <div className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center"><Clock3 className="mx-auto mb-2 text-slate-600" size={22} /><p className="text-sm text-slate-400">No tasks in the queue.</p><p className="mt-1 text-xs text-slate-600">New jobs will appear here when created.</p></div>}
          </section>

          <section className="rounded-2xl border border-white/[0.08] bg-[#0b1421] p-5">
            <div className="mb-4 flex items-center gap-2"><Bot size={17} className="text-cyan-200" /><h2 className="font-semibold text-white">Local model routing</h2></div>
            <div className="rounded-xl border border-amber-300/15 bg-amber-300/[0.045] p-3"><div className="mb-1 flex items-center gap-2 text-xs font-semibold text-amber-100"><WifiOff size={14} />Integration pending</div><p className="text-xs leading-relaxed text-slate-400">This dashboard does not yet query Ollama model inventories or dispatch inference. No model is shown as available until a live endpoint is connected and verified.</p></div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="flex items-center justify-between"><span className="text-slate-400">Preferred compute</span><span className="font-medium text-slate-200">Atlas</span></div>
              <div className="flex items-center justify-between"><span className="text-slate-400">Local inference</span><span className="font-medium text-slate-200">Ollama · planned</span></div>
              <div className="flex items-center justify-between"><span className="text-slate-400">External tokens</span><span className="font-medium text-slate-200">Not required by design</span></div>
            </div>
            <Link href="/settings" className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-cyan-200 hover:text-cyan-100">Review system settings <ArrowUpRight size={14} /></Link>
          </section>
        </div>

        <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-4 text-[10px] uppercase tracking-[0.16em] text-slate-600"><span>Astra Command Center · On-prem control surface</span><span className="inline-flex items-center gap-1"><CheckCircle2 size={12} />Telemetry only · no remote actions from this screen</span></footer>
      </div>
    </div>
  );
}
