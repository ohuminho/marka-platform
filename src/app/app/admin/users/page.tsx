"use client";

import { useCallback, useEffect, useState } from "react";

import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type AdminUser = {
  id: string; name: string; email: string;
  status: "ACTIVE" | "PENDING_VERIFICATION" | "SUSPENDED" | "LOCKED" | "DELETED";
  isFounder: boolean; emailVerifiedAt: string | null; phoneVerifiedAt: string | null;
  lastLoginAt: string | null; createdAt: string;
  profile: { phone: string | null; countryCode: string | null; avatarUrl: string | null } | null;
  activity: { sessions: number; vendors: number; orders: number };
};

type UserDetail = {
  identity: {
    role: string; emailVerifiedAt: string | null; phoneVerifiedAt: string | null;
    updatedAt: string; profile: { displayName: string | null; locale: string | null; timezone: string | null } | null;
  };
  activity: {
    sessions: { id: string; createdAt: string; lastSeenAt: string | null; expiresAt: string; revokedAt: string | null; userAgent: string | null }[];
    orders: { id: string; status: string; total: number; currency: string; createdAt: string; items: { quantity: number; subtotal: number }[] }[];
    vendors: { id: string; name: string; businessType: string | null; status: string; verified: boolean; createdAt: string; store: { name: string; status: string } | null }[];
    roles: { assignedAt: string; name: string; description: string | null; permissions: string[] }[];
    transactions: { id: string; reference: string; type: string; direction: string; status: string; currency: string; createdAt: string }[];
    auditHistory: { id: string; action: string; actorType: string; createdAt: string; actor: { name: string; email: string } | null }[];
    securityHistory: { id: string; type: string; severity: string; createdAt: string }[];
    riskSignals: { id: string; type: string; score: number; status: string; source: string; reason: string | null; createdAt: string }[];
  };
};

const statusLabel: Record<AdminUser["status"], string> = {
  ACTIVE: "Activo", PENDING_VERIFICATION: "Verificação pendente",
  SUSPENDED: "Suspenso", LOCKED: "Bloqueado", DELETED: "Eliminado",
};

const dateLabel = (value: string | null) => value
  ? new Intl.DateTimeFormat("pt-PT", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value))
  : "—";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("ALL");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  const [selected, setSelected] = useState<AdminUser | null>(null);
  const [reason, setReason] = useState("");
  const [detail, setDetail] = useState<UserDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  async function openUser(user: AdminUser) {
    setSelected(user);
    setReason("");
    setDetail(null);
    setDetailLoading(true);
    try {
      const response = await fetch(`/api/admin/users/${encodeURIComponent(user.id)}`, {
        credentials: "include", cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message ?? "Não foi possível carregar a ficha.");
      setDetail(payload as UserDetail);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro ao carregar a ficha.");
    } finally {
      setDetailLoading(false);
    }
  }

  const loadUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams({ q: query, status, page: String(page), pageSize: "20" });
      const response = await fetch(`/api/admin/users?${params.toString()}`, {
        credentials: "include", cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message ?? "Falha ao carregar utilizadores.");
      setUsers(payload.data ?? []);
      setTotal(payload.pagination?.total ?? 0);
      setPages(Math.max(1, payload.pagination?.pages ?? 1));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro inesperado.");
    } finally {
      setLoading(false);
    }
  }, [query, status, page]);

  useEffect(() => {
    const timer = window.setTimeout(() => { void loadUsers(); }, 0);
    return () => window.clearTimeout(timer);
  }, [loadUsers]);

  async function changeStatus(user: AdminUser) {
    if (user.isFounder) return;
    const nextStatus = user.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    if (reason.trim().length < 8) {
      setError("Registe um motivo com pelo menos 8 caracteres antes de continuar.");
      return;
    }
    setBusyId(user.id);
    setError("");
    try {
      const response = await fetch("/api/admin/users", {
        method: "PATCH", credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: user.id, status: nextStatus, reason: reason.trim() }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message ?? "Não foi possível actualizar a conta.");
      setSelected(null);
      setReason("");
      await loadUsers();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Erro inesperado.");
    } finally {
      setBusyId("");
    }
  }

  return (
    <DynamicBackground>
      <AppShell>
        <main className="space-y-7 pb-12">
          <header className="relative overflow-hidden rounded-[28px] border border-amber-300/15 bg-[#0b0b0e]/85 p-7 shadow-2xl md:p-9">
            <div className="pointer-events-none absolute -right-16 -top-24 h-72 w-72 rounded-full border border-amber-300/10" />
            <div className="pointer-events-none absolute -right-7 -top-14 h-52 w-52 rounded-full border border-amber-300/10" />
            <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-[10px] font-semibold uppercase tracking-[0.32em] text-amber-300/70">MARKA / Owner Control Center · Gestão de identidade</p><a href="/app/owner" className="rounded-xl border border-amber-300/20 px-3 py-2 text-xs text-amber-100/80 transition hover:bg-amber-300/10">← Voltar ao Centro de Controlo</a></div>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-5">
              <div>
                <h1 className="text-3xl font-semibold tracking-tight text-white md:text-4xl">Gestão de utilizadores</h1>
                <p className="mt-2 max-w-2xl text-sm text-white/50">Controlo de contas, verificação e integridade da comunidade. Todas as alterações administrativas ficam registadas.</p>
              </div>
              <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-5 py-3">
                <p className="text-[10px] uppercase tracking-[0.2em] text-white/35">Contas encontradas</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-amber-200">{total.toLocaleString("pt-PT")}</p>
              </div>
            </div>
          </header>

          <section className="rounded-2xl border border-white/10 bg-[#111114]/85 p-4 md:p-5">
            <div className="flex flex-col gap-3 md:flex-row">
              <label className="min-w-0 flex-1">
                <span className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/35">Pesquisa global</span>
                <input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder="Nome, e-mail ou telefone..." className="w-full rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm text-white outline-none transition placeholder:text-white/25 focus:border-amber-300/40" />
              </label>
              <label className="md:w-64">
                <span className="mb-2 block text-[10px] uppercase tracking-[0.2em] text-white/35">Estado da conta</span>
                <select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }} className="w-full rounded-xl border border-white/10 bg-[#17171b] px-4 py-3 text-sm text-white outline-none focus:border-amber-300/40">
                  <option value="ALL">Todos os estados</option>
                  <option value="ACTIVE">Activos</option>
                  <option value="PENDING_VERIFICATION">Verificação pendente</option>
                  <option value="SUSPENDED">Suspensos</option>
                  <option value="LOCKED">Bloqueados</option>
                  <option value="DELETED">Eliminados</option>
                </select>
              </label>
              <button onClick={() => void loadUsers()} className="self-end rounded-xl border border-amber-300/25 bg-amber-300/10 px-5 py-3 text-sm font-medium text-amber-100 transition hover:bg-amber-300/15">Actualizar</button>
            </div>
          </section>

          {error && <div role="alert" className="rounded-xl border border-rose-400/20 bg-rose-400/10 px-4 py-3 text-sm text-rose-200">{error}</div>}

          <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111114]/85">
            <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
              <div><h2 className="text-sm font-semibold text-white">Directório de contas</h2><p className="mt-1 text-xs text-white/35">Dados reais da plataforma · ordenação por registo mais recente</p></div>
              <span className="text-xs tabular-nums text-white/40">Página {page} / {pages}</span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-white/[0.025] text-[10px] uppercase tracking-[0.16em] text-white/35">
                  <tr><th className="px-5 py-3 font-medium">Utilizador</th><th className="px-4 py-3 font-medium">Contacto</th><th className="px-4 py-3 font-medium">Estado</th><th className="px-4 py-3 font-medium">Actividade</th><th className="px-4 py-3 font-medium">Último acesso</th><th className="px-5 py-3 text-right font-medium">Detalhe</th></tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06]">
                  {loading ? <tr><td colSpan={6} className="px-5 py-14 text-center text-white/40">A consultar registos protegidos...</td></tr>
                    : users.length === 0 ? <tr><td colSpan={6} className="px-5 py-14 text-center text-white/40">Nenhuma conta corresponde aos critérios.</td></tr>
                    : users.map((user) => <tr key={user.id} className="transition hover:bg-white/[0.025]">
                      <td className="px-5 py-4"><div className="font-medium text-white">{user.name}{user.isFounder && <span className="ml-2 rounded-full border border-amber-300/20 px-2 py-0.5 text-[9px] uppercase tracking-wider text-amber-200">Founder</span>}</div><div className="mt-1 text-xs text-white/35">{user.email}</div><div className="mt-1 text-[10px] text-white/25">Registo: {dateLabel(user.createdAt)}</div></td>
                      <td className="px-4 py-4 text-xs text-white/55">{user.profile?.phone ?? "Sem telefone"}<div className="mt-1 text-[10px] text-white/30">{user.emailVerifiedAt ? "E-mail verificado" : "E-mail por verificar"}</div></td>
                      <td className="px-4 py-4"><span className={`rounded-full border px-2.5 py-1 text-[10px] ${user.status === "ACTIVE" ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200" : user.status === "SUSPENDED" ? "border-rose-400/20 bg-rose-400/10 text-rose-200" : "border-white/10 bg-white/5 text-white/55"}`}>{statusLabel[user.status]}</span></td>
                      <td className="px-4 py-4 text-xs text-white/55">{user.activity.orders} pedidos · {user.activity.vendors} lojas</td>
                      <td className="px-4 py-4 text-xs text-white/50">{dateLabel(user.lastLoginAt)}</td>
                      <td className="px-5 py-4 text-right"><button onClick={() => void openUser(user)} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 hover:border-amber-300/30 hover:text-amber-100">Abrir ficha</button></td>
                    </tr>)}
                </tbody>
              </table>
            </div>
            <div className="flex items-center justify-between border-t border-white/10 px-5 py-4">
              <p className="text-xs text-white/35">Acesso limitado pelas permissões administrativas atribuídas.</p>
              <div className="flex gap-2"><button disabled={page <= 1 || loading} onClick={() => setPage((value) => Math.max(1, value - 1))} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 disabled:opacity-30">Anterior</button><button disabled={page >= pages || loading} onClick={() => setPage((value) => Math.min(pages, value + 1))} className="rounded-lg border border-white/10 px-3 py-2 text-xs text-white/70 disabled:opacity-30">Seguinte</button></div>
            </div>
          </section>

          {selected && <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelected(null); }}>
            <section role="dialog" aria-modal="true" aria-labelledby="user-detail-title" className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl border border-amber-300/15 bg-[#101014] p-6 shadow-2xl">
              <div className="flex items-start justify-between gap-4"><div><p className="text-[10px] uppercase tracking-[0.25em] text-amber-200/60">Identity record</p><h2 id="user-detail-title" className="mt-2 text-2xl font-semibold text-white">{selected.name}</h2><p className="mt-1 text-sm text-white/45">{selected.email}</p></div><button onClick={() => setSelected(null)} aria-label="Fechar ficha" className="rounded-lg border border-white/10 px-3 py-2 text-white/60">✕</button></div>
              <div className="mt-6 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Estado</p><p className="mt-2 text-sm text-white">{statusLabel[selected.status]}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Telefone</p><p className="mt-2 text-sm text-white">{selected.profile?.phone ?? "Não indicado"}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Pedidos</p><p className="mt-2 text-sm text-white">{selected.activity.orders}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Lojas</p><p className="mt-2 text-sm text-white">{selected.activity.vendors}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Criada em</p><p className="mt-2 text-sm text-white">{dateLabel(selected.createdAt)}</p></div>
                <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-wider text-white/35">Último acesso</p><p className="mt-2 text-sm text-white">{dateLabel(selected.lastLoginAt)}</p></div>
              </div>
              <div className="mt-6 border-t border-white/10 pt-5">
                <div className="flex items-center justify-between gap-3"><h3 className="text-sm font-semibold text-white">Histórico e actividade da conta</h3>{detailLoading && <span className="text-[10px] text-white/40">A carregar dados...</span>}</div>
                {detail && <>
                  <div className="mt-3 grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-white/[0.03] p-3"><p className="text-white/35">Tipo de conta</p><p className="mt-1 text-white">{detail.identity.role}</p></div>
                    <div className="rounded-xl bg-white/[0.03] p-3"><p className="text-white/35">Perfil / idioma</p><p className="mt-1 text-white">{detail.identity.profile?.displayName || "—"} · {detail.identity.profile?.locale || "—"}</p></div>
                    <div className="rounded-xl bg-white/[0.03] p-3"><p className="text-white/35">Telefone verificado</p><p className="mt-1 text-white">{dateLabel(detail.identity.phoneVerifiedAt)}</p></div>
                    <div className="rounded-xl bg-white/[0.03] p-3"><p className="text-white/35">Conta actualizada</p><p className="mt-1 text-white">{dateLabel(detail.identity.updatedAt)}</p></div>
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Encomendas recentes</p><p className="mt-1 text-xl text-white">{detail.activity.orders.length}</p>{detail.activity.orders.slice(0,4).map(order => <p key={order.id} className="mt-2 text-[11px] text-white/60">{order.status} · {new Intl.NumberFormat("pt-AO",{style:"currency",currency:order.currency,maximumFractionDigits:0}).format(order.total)}</p>)}</div>
                    <div className="rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Empresas / lojas</p><p className="mt-1 text-xl text-white">{detail.activity.vendors.length}</p>{detail.activity.vendors.slice(0,4).map(vendor => <p key={vendor.id} className="mt-2 text-[11px] text-white/60">{vendor.name} · {vendor.status}</p>)}</div>
                  </div>
                  <div className="mt-4 rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Acessos e permissões atribuídos</p>{detail.activity.roles.length ? detail.activity.roles.map(role => <div key={role.name} className="mt-2"><p className="text-xs text-amber-100">{role.name}</p><p className="text-[10px] text-white/40">{role.permissions.length} permissões · desde {dateLabel(role.assignedAt)}</p></div>) : <p className="mt-2 text-xs text-white/45">Sem perfis operacionais delegados.</p>}</div>
                  <div className="mt-4 rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Sessões recentes</p>{detail.activity.sessions.length ? detail.activity.sessions.slice(0,5).map(session => <p key={session.id} className="mt-2 text-[11px] text-white/60">{dateLabel(session.lastSeenAt || session.createdAt)} · {session.revokedAt ? "Revogada" : session.expiresAt ? "Registada" : "—"} · {(session.userAgent || "Dispositivo não identificado").slice(0,90)}</p>) : <p className="mt-2 text-xs text-white/45">Sem sessões registadas.</p>}</div>
                  <div className="mt-4 rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Transacções recentes</p>{detail.activity.transactions.length ? detail.activity.transactions.slice(0,5).map(tx => <p key={tx.id} className="mt-2 text-[11px] text-white/60">{tx.type} · {tx.status} · {tx.reference}</p>) : <p className="mt-2 text-xs text-white/45">Sem transacções associadas como actor.</p>}</div>
                  <div className="mt-4 rounded-xl border border-white/10 p-3"><p className="text-[10px] uppercase text-white/35">Auditoria, segurança e risco</p>{detail.activity.auditHistory.slice(0,5).map(item => <p key={item.id} className="mt-2 text-[11px] text-white/60">{item.action} · {dateLabel(item.createdAt)} · {item.actor?.name || item.actorType}</p>)}{detail.activity.securityHistory.slice(0,3).map(item => <p key={item.id} className="mt-2 text-[11px] text-rose-200/70">{item.severity} · {item.type} · {dateLabel(item.createdAt)}</p>)}{detail.activity.riskSignals.slice(0,3).map(item => <p key={item.id} className="mt-2 text-[11px] text-amber-100/70">Risco {item.score} · {item.type} · {item.status}{item.reason ? ` · ${item.reason}` : ""}</p>)}{!detail.activity.auditHistory.length && !detail.activity.securityHistory.length && !detail.activity.riskSignals.length && <p className="mt-2 text-xs text-white/45">Sem ocorrências de auditoria ou risco associadas.</p>}</div>
                </>}
              </div>
              {selected.isFounder ? <p className="mt-5 rounded-xl border border-amber-300/20 bg-amber-300/5 p-4 text-xs text-amber-100/80">Conta do fundador protegida. Não pode ser suspensa por este módulo.</p>
                : ["ACTIVE", "SUSPENDED"].includes(selected.status) && <div className="mt-6 border-t border-white/10 pt-5"><label className="block text-xs text-white/55">Motivo obrigatório para {selected.status === "SUSPENDED" ? "reactivação" : "suspensão"}</label><textarea value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} placeholder="Descreva a razão operacional (mínimo 8 caracteres)..." className="mt-2 w-full rounded-xl border border-white/10 bg-black/30 p-3 text-sm text-white outline-none focus:border-amber-300/40" /><div className="mt-3 flex items-center justify-between gap-3"><span className="text-[10px] text-white/30">{reason.length}/500</span><button disabled={busyId === selected.id || reason.trim().length < 8} onClick={() => void changeStatus(selected)} className={`rounded-xl px-4 py-3 text-xs font-semibold disabled:opacity-40 ${selected.status === "SUSPENDED" ? "bg-emerald-300/15 text-emerald-100" : "bg-rose-400/15 text-rose-100"}`}>{busyId === selected.id ? "A processar..." : selected.status === "SUSPENDED" ? "Reactivar conta" : "Suspender conta"}</button></div></div>}
              <p className="mt-5 text-[10px] leading-relaxed text-white/25">As operações são autorizadas no servidor. O histórico de auditoria regista o operador, a acção, o motivo e o estado anterior e posterior.</p>
            </section>
          </div>}
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
