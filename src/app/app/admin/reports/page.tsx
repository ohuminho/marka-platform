"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type Metric = { total: number; last30Days: number };
type Report = {
  generatedAt: string;
  period: { from: string; to: string; days: number };
  metrics: {
    users: Metric; vendors: Metric; products: Metric; orders: Metric;
    mobilityRides: Metric; transactions: Metric;
    auditEventsLast30Days: number; criticalSecurityEventsLast30Days: number;
  };
  statuses: {
    orders: Record<string, number>;
    vendors: Record<string, number>;
    mobilityRides: Record<string, number>;
    transactions: Record<string, number>;
  };
  recentAudit: Array<{
    id: string; action: string; entityType: string | null;
    entityId: string | null; createdAt: string; actorName: string;
  }>;
  recentSecurityEvents: Array<{
    id: string; type: string; severity: string; createdAt: string; actorName: string;
  }>;
  definitions: Record<string, string>;
};

const number = (value: number) => new Intl.NumberFormat("pt-PT").format(value);
const dateTime = (value: string) => new Intl.DateTimeFormat("pt-PT", {
  dateStyle: "medium", timeStyle: "short",
}).format(new Date(value));

const metricItems: Array<{ key: keyof Report["metrics"]; label: string; note: string }> = [
  { key: "users", label: "Utilizadores", note: "Contas registadas" },
  { key: "vendors", label: "Vendedores", note: "Entidades comerciais" },
  { key: "products", label: "Produtos", note: "Catálogo registado" },
  { key: "orders", label: "Encomendas", note: "Pedidos registados" },
  { key: "mobilityRides", label: "Viagens", note: "Mobilidade registada" },
  { key: "transactions", label: "Transacções", note: "Registos financeiros, não receita" },
];

function MetricCard({ label, note, total, recent }: {
  label: string; note: string; total: number; recent: number;
}) {
  return (
    <article className="rounded-2xl border border-white/[0.08] bg-[#111115]/85 p-5 transition hover:border-[#D7B45A]/30">
      <p className="text-[11px] text-white/45">{label}</p>
      <p className="mt-3 text-3xl font-semibold tracking-tight text-white tabular-nums">{number(total)}</p>
      <div className="mt-3 flex items-center justify-between border-t border-white/[0.07] pt-3">
        <span className="text-[10px] text-white/35">{note}</span>
        <span className="text-[10px] font-medium text-[#D7B45A]">+{number(recent)} / 30 dias</span>
      </div>
    </article>
  );
}

function StatusPanel({ title, values }: { title: string; values: Record<string, number> }) {
  const entries = Object.entries(values).sort((a, b) => b[1] - a[1]);
  const total = entries.reduce((sum, [, value]) => sum + value, 0);
  return (
    <section className="rounded-2xl border border-white/[0.08] bg-[#111115]/80 p-5">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-semibold text-white">{title}</h3>
        <span className="text-[10px] text-white/35">{number(total)} registos</span>
      </div>
      {entries.length === 0 ? (
        <p className="mt-5 text-xs text-white/35">Sem registos disponíveis.</p>
      ) : (
        <div className="mt-5 space-y-3">
          {entries.map(([status, value]) => (
            <div key={status}>
              <div className="mb-1.5 flex items-center justify-between gap-3 text-[11px]">
                <span className="text-white/55">{status.replaceAll("_", " ")}</span>
                <span className="tabular-nums text-white/75">{number(value)}</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-white/[0.07]">
                <div className="h-full rounded-full bg-[#D7B45A]" style={{ width: total ? `${Math.max(2, value / total * 100)}%` : "0%" }} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function AdminReportsPage() {
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/reports", {
        method: "GET", credentials: "include", cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível carregar os relatórios.");
      setReport(payload as Report);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Falha ao consultar os relatórios.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/admin/reports", {
      method: "GET", credentials: "include", cache: "no-store",
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.message || "Não foi possível carregar os relatórios.");
        return payload as Report;
      })
      .then((payload) => {
        if (!active) return;
        setReport(payload);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Falha ao consultar os relatórios.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return (
    <DynamicBackground>
      <AppShell>
        <main className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#D7B45A]/65">MARKA / Intelligence</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)]">Relatórios e Analytics</h1>
              <p className="mt-2 max-w-2xl text-sm text-[var(--theme-text)]/45">
                Indicadores operacionais agregados, estados dos serviços e trilho de auditoria da plataforma.
              </p>
            </div>
            <button type="button" onClick={() => void load()} disabled={loading}
              className="rounded-full border border-[#D7B45A]/25 px-4 py-2.5 text-[11px] font-medium text-[#D7B45A] transition hover:bg-[#D7B45A]/[0.08] disabled:opacity-40">
              {loading ? "A actualizar…" : "↻ Actualizar dados"}
            </button>
          </header>

          {error && (
            <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-400/20 bg-rose-400/[0.05] px-4 py-3">
              <p className="text-xs text-rose-200">{error}</p>
              <button type="button" onClick={() => void load()} className="text-[10px] font-semibold text-[#D7B45A] underline">Tentar novamente</button>
            </div>
          )}

          {loading && !report ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115]/70 p-8 text-sm text-white/45">A consultar dados reais da plataforma…</div>
          ) : report ? (
            <>
              <section className="rounded-2xl border border-[#D7B45A]/15 bg-[#111115]/75 p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-[9px] uppercase tracking-[0.22em] text-[#D7B45A]/65">Período de análise</p>
                    <p className="mt-2 text-sm text-white">{dateTime(report.period.from)} — {dateTime(report.period.to)}</p>
                  </div>
                  <p className="text-[10px] text-white/35">Fonte: base de dados principal · Actualizado {dateTime(report.generatedAt)}</p>
                </div>
              </section>

              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {metricItems.map((item) => {
                  const metric = report.metrics[item.key] as Metric;
                  return <MetricCard key={item.key} label={item.label} note={item.note} total={metric.total} recent={metric.last30Days} />;
                })}
              </section>

              <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <article className="rounded-2xl border border-white/[0.08] bg-[#111115]/80 p-5">
                  <p className="text-[10px] text-white/40">Eventos de auditoria</p>
                  <p className="mt-3 text-2xl font-semibold text-white tabular-nums">{number(report.metrics.auditEventsLast30Days)}</p>
                  <p className="mt-1 text-[10px] text-white/30">Últimos 30 dias</p>
                </article>
                <article className="rounded-2xl border border-rose-400/20 bg-rose-500/[0.045] p-5">
                  <p className="text-[10px] text-rose-200/65">Alertas críticos de segurança</p>
                  <p className="mt-3 text-2xl font-semibold text-white tabular-nums">{number(report.metrics.criticalSecurityEventsLast30Days)}</p>
                  <p className="mt-1 text-[10px] text-rose-100/40">Últimos 30 dias</p>
                </article>
                <div className="rounded-2xl border border-white/[0.08] bg-[#111115]/80 p-5 sm:col-span-2">
                  <p className="text-[10px] text-white/40">Definição financeira</p>
                  <p className="mt-3 text-xs leading-5 text-white/60">{report.definitions.transactions}</p>
                </div>
              </section>

              <section className="space-y-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.22em] text-[#D7B45A]/65">Operational health</p>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--theme-text)]">Distribuição por estado</h2>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <StatusPanel title="Encomendas" values={report.statuses.orders} />
                  <StatusPanel title="Vendedores" values={report.statuses.vendors} />
                  <StatusPanel title="Mobilidade" values={report.statuses.mobilityRides} />
                  <StatusPanel title="Transacções" values={report.statuses.transactions} />
                </div>
              </section>

              <section className="space-y-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.22em] text-rose-200/65">Security monitoring</p>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--theme-text)]">Eventos de segurança recentes</h2>
                  <p className="mt-1 text-xs text-[var(--theme-text)]/40">Até 10 eventos dos últimos 30 dias. Endereços IP e metadata técnica não são expostos.</p>
                </div>
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111115]/80">
                  {report.recentSecurityEvents.length === 0 ? (
                    <p className="p-5 text-xs text-white/35">Não existem eventos de segurança registados neste período.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[560px] text-left">
                        <thead className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.16em] text-white/30">
                          <tr><th className="px-5 py-3 font-medium">Evento</th><th className="px-5 py-3 font-medium">Severidade</th><th className="px-5 py-3 font-medium">Responsável</th><th className="px-5 py-3 font-medium">Data</th></tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {report.recentSecurityEvents.map((event) => (
                            <tr key={event.id}>
                              <td className="px-5 py-3 text-xs text-white/75">{event.type.replaceAll("_", " ")}</td>
                              <td className={"px-5 py-3 text-[10px] font-semibold " + (event.severity === "CRITICAL" ? "text-rose-300" : event.severity === "WARNING" ? "text-amber-200" : "text-white/50")}>{event.severity}</td>
                              <td className="px-5 py-3 text-xs text-white/55">{event.actorName}</td>
                              <td className="px-5 py-3 text-xs text-white/40">{dateTime(event.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>

              <section className="space-y-3">
                <div>
                  <p className="text-[9px] uppercase tracking-[0.22em] text-[#D7B45A]/65">Governance</p>
                  <h2 className="mt-1 text-lg font-semibold text-[var(--theme-text)]">Actividade administrativa recente</h2>
                  <p className="mt-1 text-xs text-[var(--theme-text)]/40">Últimos 12 eventos, sem exposição de IPs ou metadata sensível.</p>
                </div>
                <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111115]/80">
                  {report.recentAudit.length === 0 ? (
                    <p className="p-5 text-xs text-white/35">Ainda não existem eventos de auditoria.</p>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[620px] text-left">
                        <thead className="border-b border-white/[0.07] text-[9px] uppercase tracking-[0.16em] text-white/30">
                          <tr><th className="px-5 py-3 font-medium">Acção</th><th className="px-5 py-3 font-medium">Entidade</th><th className="px-5 py-3 font-medium">Responsável</th><th className="px-5 py-3 font-medium">Data</th></tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05]">
                          {report.recentAudit.map((event) => (
                            <tr key={event.id}>
                              <td className="px-5 py-3 text-xs text-white/75">{event.action.replaceAll("_", " ")}</td>
                              <td className="px-5 py-3 text-xs text-white/45">{event.entityType || "—"}</td>
                              <td className="px-5 py-3 text-xs text-white/55">{event.actorName}</td>
                              <td className="px-5 py-3 text-xs text-white/40">{dateTime(event.createdAt)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </section>
            </>
          ) : !error ? (
            <div className="rounded-2xl border border-white/[0.08] bg-[#111115]/70 p-8 text-sm text-white/45">Não existem dados de relatório para apresentar.</div>
          ) : null}
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
