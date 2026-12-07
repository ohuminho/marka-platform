"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type Finding = {
  type: string;
  severity: "INFO" | "WARNING" | "CRITICAL";
  settlementId: string | null;
  reconciliationId: string | null;
  vendorId: string | null;
  provider: string | null;
  currency: string | null;
  amountMinor: string | null;
  differenceMinor: string | null;
  ageMinutes: number;
  message: string;
  createdAt: string;
  updatedAt: string;
};
type Controls = {
  organizationId: string;
  generatedAt: string;
  totals: {
    settlements: number; pending: number; processing: number; completed: number;
    failed: number; reconciled: number; reconciliations: number; matched: number;
    mismatches: number; unresolved: number;
  };
  findings: Finding[];
};

const fmt = (value: number) => new Intl.NumberFormat("pt-PT").format(value);
const when = (value: string) => new Intl.DateTimeFormat("pt-PT", {
  dateStyle: "medium", timeStyle: "short",
}).format(new Date(value));
const severityLabel = (value: Finding["severity"]) =>
  value === "CRITICAL" ? "Crítico" : value === "WARNING" ? "Atenção" : "Informativo";

function Metric({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return <article className="rounded-2xl border border-white/[0.08] bg-[#111115]/85 p-5">
    <p className="text-[11px] text-white/45">{label}</p>
    <p className="mt-3 text-3xl font-semibold tabular-nums text-white">{fmt(value)}</p>
    {detail ? <p className="mt-2 text-[10px] text-white/35">{detail}</p> : null}
  </article>;
}

export default function AdminFinancePage() {
  const [data, setData] = useState<Controls | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    try {
      const response = await fetch("/api/admin/finance/controls", {
        credentials: "include", cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao consultar controlos financeiros.");
      setData(payload as Controls);
      setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar os controlos financeiros.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(false); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);

  const findings = data?.findings ?? [];
  return <DynamicBackground><AppShell>
    <main className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-[0.28em] text-[#D7B45A]/70">MARKA / Finance Control</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)]">Controlo financeiro</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--theme-text)]/50">
            Supervisão de liquidações, reconciliações e anomalias financeiras. Este painel é de consulta e não movimenta fundos.
          </p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading}
          className="rounded-full border border-[#D7B45A]/30 px-4 py-2.5 text-xs font-medium text-[#D7B45A] disabled:opacity-40">
          {loading ? "A actualizar…" : "Actualizar dados"}
        </button>
      </header>

      {error ? <section role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-4">
        <p className="text-sm text-rose-200">{error}</p>
        <button type="button" onClick={() => void load()} className="mt-3 text-xs text-[#D7B45A] underline">Tentar novamente</button>
      </section> : null}

      {loading && !data ? <div className="rounded-2xl border border-white/[0.08] p-7 text-sm text-white/45">A consultar registos financeiros…</div> : null}
      {data ? <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Liquidações" value={data.totals.settlements} />
          <Metric label="Pendentes" value={data.totals.pending} />
          <Metric label="Em processamento" value={data.totals.processing} />
          <Metric label="Concluídas" value={data.totals.completed + data.totals.reconciled} />
          <Metric label="Falhadas" value={data.totals.failed} />
        </section>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Reconciliações" value={data.totals.reconciliations} />
          <Metric label="Correspondências" value={data.totals.matched} />
          <Metric label="Divergências" value={data.totals.mismatches} />
          <Metric label="Por resolver" value={data.totals.unresolved} />
        </section>
        <section className="rounded-2xl border border-white/[0.08] bg-[#111115]/80">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] p-5">
            <div>
              <h2 className="text-base font-semibold text-white">Ocorrências que exigem atenção</h2>
              <p className="mt-1 text-xs text-white/40">Alertas calculados a partir dos registos reais de liquidação e reconciliação.</p>
            </div>
            <span className="text-[10px] text-white/35">{findings.length} ocorrência(s)</span>
          </div>
          {findings.length ? <div className="divide-y divide-white/[0.06]">
            {findings.map((item, index) => <article key={item.type + (item.settlementId ?? "") + (item.reconciliationId ?? "") + index} className="grid gap-3 p-5 md:grid-cols-[auto_1fr_auto] md:items-start">
              <span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] ${item.severity === "CRITICAL" ? "border-rose-400/30 bg-rose-500/[0.08] text-rose-200" : item.severity === "WARNING" ? "border-amber-300/25 bg-amber-400/[0.06] text-amber-200" : "border-white/10 text-white/50"}`}>{severityLabel(item.severity)}</span>
              <div>
                <p className="text-sm text-white">{item.message}</p>
                <p className="mt-2 break-all text-[10px] text-white/35">Liquidação: {item.settlementId ?? "—"} · Reconciliação: {item.reconciliationId ?? "—"}</p>
                <p className="mt-1 text-[10px] text-white/35">Prestador: {item.provider ?? "Não indicado"} · Antiguidade: {fmt(item.ageMinutes)} min · Actualizado: {when(item.updatedAt)}</p>
                {item.amountMinor ? <p className="mt-1 text-[10px] text-white/45">Montante em unidades mínimas: {item.amountMinor} {item.currency ?? ""}{item.differenceMinor ? ` · Diferença: ${item.differenceMinor}` : ""}</p> : null}
              </div>
              <span className="text-[10px] uppercase tracking-wide text-white/30">{item.type.replaceAll("_", " ")}</span>
            </article>)}
          </div> : <p className="p-7 text-sm text-emerald-200/70">Não foram detectadas ocorrências pelos controlos actuais.</p>}
        </section>
        <p className="text-[10px] text-white/30">Dados actualizados em {when(data.generatedAt)}. Montantes apresentados em unidades mínimas da moeda; não são convertidos nem interpretados como receita da MARKA.</p>
      </> : null}
    </main>
  </AppShell></DynamicBackground>;
}
