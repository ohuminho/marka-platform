"use client";

import { useCallback, useEffect, useState } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type Finding = {
  type: string; severity: "INFO" | "WARNING" | "CRITICAL";
  settlementId: string | null; reconciliationId: string | null; vendorId: string | null;
  provider: string | null; currency: string | null; amountMinor: string | null;
  differenceMinor: string | null; ageMinutes: number; message: string;
  createdAt: string; updatedAt: string;
};
type Controls = {
  organizationId: string; generatedAt: string;
  totals: { settlements: number; pending: number; processing: number; completed: number; failed: number; reconciled: number; reconciliations: number; matched: number; mismatches: number; unresolved: number };
  findings: Finding[];
};
type Ledger = {
  generatedAt: string;
  commissions: Array<{ id: string; orderId: string; amountMinor: string; currency: string; rateBps: number; status: string; createdAt: string; vendor: { name: string }; order: { status: string; total: string; currency: string; createdAt: string } | null; transaction: { id: string; status: string; reference: string } | null }>;
  settlements: Array<{ id: string; amountMinor: string; currency: string; status: string; periodStart: string; periodEnd: string; providerReference: string | null; createdAt: string; vendor: { name: string }; financialInstrument: { provider: string; displayName: string | null; maskedValue: string | null; status: string }; reconciliation: { id: string; provider: string; status: string; expectedMinor: string; actualMinor: string; differenceMinor: string; currency: string; reference: string | null; updatedAt: string } | null }>;
  transactions: Array<{ id: string; type: string; direction: string; status: string; amountMinor: string; currency: string; reference: string; referenceType: string | null; orderId: string | null; vendorId: string | null; createdAt: string; completedAt: string | null; vendor: { name: string } | null }>;
  totals: { commissions: Array<{ status: string; currency: string; count: number; amountMinor: string }>; settlements: Array<{ status: string; currency: string; count: number; amountMinor: string }>; transactions: Array<{ status: string; type: string; currency: string; count: number; amountMinor: string }> };
  limits: { commissions: number; settlements: number; transactions: number };
};

const fmt = (value: number) => new Intl.NumberFormat("pt-PT").format(value);
const when = (value: string) => new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
const severityLabel = (value: Finding["severity"]) => value === "CRITICAL" ? "Crítico" : value === "WARNING" ? "Atenção" : "Informativo";
const label = (value: string) => value.replaceAll("_", " ").toLocaleLowerCase("pt-PT").replace(/^./, c => c.toLocaleUpperCase("pt-PT"));
const minor = (value: string, currency: string) => `${new Intl.NumberFormat("pt-PT").format(BigInt(value))} ${currency}`;

function Metric({ label, value, detail }: { label: string; value: number; detail?: string }) {
  return <article className="rounded-2xl border border-white/[0.08] bg-[#111115]/85 p-5">
    <p className="text-[11px] text-white/45">{label}</p><p className="mt-3 text-3xl font-semibold tabular-nums text-white">{fmt(value)}</p>
    {detail ? <p className="mt-2 text-[10px] text-white/35">{detail}</p> : null}
  </article>;
}
function TableWrap({ title, note, children }: { title: string; note: string; children: React.ReactNode }) {
  return <section className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#111115]/80">
    <header className="border-b border-white/[0.07] p-5"><h2 className="text-base font-semibold text-white">{title}</h2><p className="mt-1 text-xs text-white/40">{note}</p></header>
    {children}
  </section>;
}
function Empty({ children }: { children: React.ReactNode }) {
  return <p className="p-6 text-sm text-white/40">{children}</p>;
}

export default function AdminFinancePage() {
  const [data, setData] = useState<Controls | null>(null);
  const [ledger, setLedger] = useState<Ledger | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    const [controlsResult, ledgerResult] = await Promise.allSettled([
      fetch("/api/admin/finance/controls", { credentials: "include", cache: "no-store" }),
      fetch("/api/admin/finance/ledger", { credentials: "include", cache: "no-store" }),
    ]);
    try {
      if (controlsResult.status !== "fulfilled") throw controlsResult.reason;
      const response = controlsResult.value;
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao consultar controlos financeiros.");
      setData(payload as Controls); setError(null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Não foi possível carregar os controlos financeiros.");
    }
    try {
      if (ledgerResult.status !== "fulfilled") throw ledgerResult.reason;
      const response = ledgerResult.value;
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Falha ao consultar o livro financeiro.");
      setLedger(payload as Ledger); setLedgerError(null);
    } catch (cause) {
      setLedgerError(cause instanceof Error ? cause.message : "Não foi possível carregar o detalhe financeiro.");
    }
    setLoading(false);
  }, []);

  useEffect(() => { const timer = window.setTimeout(() => { void load(false); }, 0); return () => window.clearTimeout(timer); }, [load]);
  const findings = data?.findings ?? [];

  return <DynamicBackground><AppShell>
    <main className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div><p className="text-[10px] uppercase tracking-[0.28em] text-[#D7B45A]/70">MARKA / Finance Control</p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)]">Controlo financeiro</h1>
          <p className="mt-2 max-w-2xl text-sm text-[var(--theme-text)]/50">Comissões, liquidações, transacções, reconciliações e anomalias. Painel de consulta: não movimenta fundos nem mantém carteiras de vendedores.</p>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} className="rounded-full border border-[#D7B45A]/30 px-4 py-2.5 text-xs font-medium text-[#D7B45A] disabled:opacity-40">{loading ? "A actualizar…" : "Actualizar dados"}</button>
      </header>

      {error ? <section role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/[0.06] p-4"><p className="text-sm text-rose-200">{error}</p></section> : null}
      {loading && !data ? <div className="rounded-2xl border border-white/[0.08] p-7 text-sm text-white/45">A consultar registos financeiros…</div> : null}

      {data ? <>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Metric label="Liquidações" value={data.totals.settlements}/><Metric label="Pendentes" value={data.totals.pending}/>
          <Metric label="Em processamento" value={data.totals.processing}/><Metric label="Concluídas" value={data.totals.completed + data.totals.reconciled}/>
          <Metric label="Falhadas" value={data.totals.failed}/>
        </section>
        <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Metric label="Reconciliações" value={data.totals.reconciliations}/><Metric label="Correspondências" value={data.totals.matched}/>
          <Metric label="Divergências" value={data.totals.mismatches}/><Metric label="Por resolver" value={data.totals.unresolved}/>
        </section>
        <TableWrap title="Ocorrências que exigem atenção" note="Alertas calculados a partir dos registos reais de liquidação e reconciliação.">
          {findings.length ? <div className="divide-y divide-white/[0.06]">{findings.map((item, index) => <article key={item.type + (item.settlementId ?? "") + (item.reconciliationId ?? "") + index} className="grid gap-3 p-5 md:grid-cols-[auto_1fr_auto] md:items-start">
            <span className={`w-fit rounded-full border px-2.5 py-1 text-[10px] ${item.severity === "CRITICAL" ? "border-rose-400/30 bg-rose-500/[0.08] text-rose-200" : item.severity === "WARNING" ? "border-amber-300/25 bg-amber-400/[0.06] text-amber-200" : "border-white/10 text-white/50"}`}>{severityLabel(item.severity)}</span>
            <div><p className="text-sm text-white">{item.message}</p><p className="mt-2 break-all text-[10px] text-white/35">Liquidação: {item.settlementId ?? "—"} · Reconciliação: {item.reconciliationId ?? "—"}</p>
              <p className="mt-1 text-[10px] text-white/35">Prestador: {item.provider ?? "Não indicado"} · Antiguidade: {fmt(item.ageMinutes)} min · Actualizado: {when(item.updatedAt)}</p>
              {item.amountMinor ? <p className="mt-1 text-[10px] text-white/45">Montante em unidades mínimas: {item.amountMinor} {item.currency ?? ""}{item.differenceMinor ? ` · Diferença: ${item.differenceMinor}` : ""}</p> : null}</div>
            <span className="text-[10px] uppercase tracking-wide text-white/30">{label(item.type)}</span>
          </article>)}</div> : <Empty>Não foram detectadas ocorrências pelos controlos actuais.</Empty>}
        </TableWrap>
      </> : null}

      {ledgerError ? <section role="alert" className="rounded-xl border border-amber-300/20 bg-amber-400/[0.05] p-4 text-sm text-amber-100">{ledgerError}</section> : null}
      {ledger ? <>
        <section className="space-y-3"><div><h2 className="text-lg font-semibold text-white">Comissões registadas</h2><p className="mt-1 text-xs text-white/40">Resumo por estado, moeda e registos recentes. A comissão só é receita reconhecível após confirmação contabilística.</p></div>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{ledger.totals.commissions.map((item) => <article key={item.status + item.currency} className="rounded-xl border border-white/[0.08] bg-[#111115]/80 p-4"><p className="text-[10px] uppercase tracking-wide text-white/45">{label(item.status)} · {item.currency}</p><p className="mt-2 text-xl font-semibold text-white">{fmt(item.count)} registo(s)</p><p className="mt-1 text-xs text-[#D7B45A]">{minor(item.amountMinor, item.currency)} <span className="text-white/30">unidades mínimas</span></p></article>)}</div>
        </section>
        <TableWrap title="Últimas comissões" note={`Até ${ledger.limits.commissions} registos · montantes apresentados em unidades mínimas da moeda.`}>
          {ledger.commissions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-white/35"><tr>{["Empresa","Encomenda","Taxa","Estado","Comissão","Data"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{ledger.commissions.map(row=><tr key={row.id} className="text-white/75"><td className="px-4 py-3">{row.vendor.name}</td><td className="px-4 py-3 font-mono text-[10px]">{row.orderId.slice(0,10)} · {row.order?.status ?? "—"}</td><td className="px-4 py-3">{(row.rateBps/100).toFixed(2)}%</td><td className="px-4 py-3">{label(row.status)}</td><td className="px-4 py-3 tabular-nums">{minor(row.amountMinor,row.currency)}</td><td className="px-4 py-3 text-white/45">{when(row.createdAt)}</td></tr>)}</tbody></table></div> : <Empty>Não existem registos de comissão para esta organização.</Empty>}
        </TableWrap>
        <TableWrap title="Liquidações a vendedores" note={`Até ${ledger.limits.settlements} registos · dados bancários completos nunca são expostos neste painel.`}>
          {ledger.settlements.length ? <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-white/35"><tr>{["Empresa","Prestador / destino","Estado","Montante","Referência externa","Reconciliação"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{ledger.settlements.map(row=><tr key={row.id} className="text-white/75"><td className="px-4 py-3">{row.vendor.name}</td><td className="px-4 py-3">{row.financialInstrument.provider}<p className="mt-1 text-[10px] text-white/35">{row.financialInstrument.displayName ?? row.financialInstrument.maskedValue ?? "Destino protegido"}</p><p className="text-[10px] text-white/30">Destino: {label(row.financialInstrument.status)}</p></td><td className="px-4 py-3">{label(row.status)}</td><td className="px-4 py-3 tabular-nums">{minor(row.amountMinor,row.currency)}</td><td className="px-4 py-3 font-mono text-[10px]">{row.providerReference ?? "Sem referência"}</td><td className="px-4 py-3">{row.reconciliation ? <>{label(row.reconciliation.status)}<p className="mt-1 text-[10px] text-white/35">Esperado: {minor(row.reconciliation.expectedMinor,row.reconciliation.currency)}</p><p className="text-[10px] text-white/35">Confirmado: {minor(row.reconciliation.actualMinor,row.reconciliation.currency)}</p><p className="text-[10px] text-white/45">Diferença: {minor(row.reconciliation.differenceMinor,row.reconciliation.currency)}</p></> : "Por reconciliar"}</td></tr>)}</tbody></table></div> : <Empty>Não existem liquidações registadas para esta organização.</Empty>}
        </TableWrap>
        <TableWrap title="Livro de transacções" note={`Até ${ledger.limits.transactions} registos · não representa saldo custodiado pela MARKA.`}>
          {ledger.transactions.length ? <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-xs"><thead className="text-[10px] uppercase tracking-wide text-white/35"><tr>{["Tipo","Direcção","Estado","Empresa","Referência","Montante","Data"].map(x=><th key={x} className="px-4 py-3 font-medium">{x}</th>)}</tr></thead><tbody className="divide-y divide-white/[0.06]">{ledger.transactions.map(row=><tr key={row.id} className="text-white/75"><td className="px-4 py-3">{label(row.type)}</td><td className="px-4 py-3">{label(row.direction)}</td><td className="px-4 py-3">{label(row.status)}</td><td className="px-4 py-3">{row.vendor?.name ?? "—"}</td><td className="px-4 py-3 font-mono text-[10px]">{row.reference}</td><td className="px-4 py-3 tabular-nums">{minor(row.amountMinor,row.currency)}</td><td className="px-4 py-3 text-white/45">{when(row.createdAt)}</td></tr>)}</tbody></table></div> : <Empty>Não existem transacções associadas a vendedores nesta organização.</Empty>}
        </TableWrap>
        <p className="text-[10px] text-white/30">Livro actualizado em {when(ledger.generatedAt)}. São apresentados no máximo 100 registos por secção. Os valores BigInt são mostrados em unidades mínimas e não foram convertidos em kwanzas inteiros nem interpretados como receita líquida.</p>
      </> : null}
      {data ? <p className="text-[10px] text-white/30">Controlos actualizados em {when(data.generatedAt)}. A MARKA não detém fundos dos vendedores através deste painel.</p> : null}
    </main>
  </AppShell></DynamicBackground>;
}
