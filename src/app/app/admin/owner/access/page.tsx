"use client";

import { useCallback, useEffect, useState } from "react";
import type { FormEvent } from "react";
import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";

type AccessRole = {
  id: string;
  name: string;
  description: string | null;
  permissions: string[];
};

type StaffMember = {
  id: string;
  name: string;
  email: string;
  status: string;
  roles: string[];
  assignedAt: string;
};

type AccessData = {
  generatedAt: string;
  roles: AccessRole[];
  staff: StaffMember[];
};

const roleLabels: Record<string, string> = {
  SUPPORT_OPERATOR: "Apoio e conformidade",
  MARKETPLACE_OPERATOR: "Operações Marketplace",
  MOBILITY_OPERATOR: "Operações Mobility",
  TRUST_OPERATOR: "Confiança e segurança",
  ANALYST_READONLY: "Analista · leitura",
  FINANCE_AUDITOR_READONLY: "Auditoria financeira · leitura",
  COMPLIANCE_REVIEWER: "Conformidade · revisão",
};

const permissionLabels: Record<string, string> = {
  ADMIN_USERS_READ: "Consultar utilizadores",
  ADMIN_USERS_MANAGE: "Gerir utilizadores",
  ADMIN_LEADS_READ: "Consultar pedidos comerciais",
  ADMIN_LEADS_MANAGE: "Actualizar pedidos comerciais",
  ADMIN_COMPLIANCE_READ: "Consultar conformidade",
  ADMIN_COMPLIANCE_MANAGE: "Rever e decidir conformidade",
  ADMIN_FINANCE_READ: "Consultar controlos financeiros e liquidações",
  ADMIN_SUPPORT_READ: "Consultar todos os pedidos de suporte",
  ADMIN_SUPPORT_MANAGE: "Responder e gerir pedidos de suporte",
  ADMIN_VENDORS_READ: "Consultar lojas",
  ADMIN_VENDORS_REVIEW: "Aprovar ou suspender lojas",
  ADMIN_STORE_CLAIMS_REVIEW: "Rever reivindicações de lojas",
  ADMIN_ADS_READ: "Consultar campanhas",
  ADMIN_ADS_MANAGE: "Gerir campanhas",
  ADMIN_PRIVATE_PROFESSIONALS_REVIEW: "Verificar profissionais",
  ADMIN_MOBILITY_READ: "Consultar motoristas",
  ADMIN_MOBILITY_REVIEW: "Rever motoristas",
  ADMIN_FREIGHT_READ: "Consultar operações de carga",
  ADMIN_FREIGHT_MANAGE: "Gerir operações de carga",
  ADMIN_TRUST_READ: "Consultar ocorrências",
  ADMIN_TRUST_MANAGE: "Decidir medidas de segurança",
  ADMIN_GROWTH_READ: "Consultar analytics de crescimento",
  ADMIN_REPORTS_READ: "Consultar relatórios",
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat("pt-PT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(value));
}

export default function MarkaOwnerAccessPage() {
  const [data, setData] = useState<AccessData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState("");
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const response = await fetch("/api/admin/owner/access", {
        credentials: "include",
        cache: "no-store",
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.message || "Não foi possível carregar os acessos.");
      setData(payload as AccessData);
      setRoleId((current) => current || payload.roles?.[0]?.id || "");
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Erro inesperado." });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => { void load(); }, 0);
    return () => window.clearTimeout(timer);
  }, [load]);


  async function mutate(payload: Record<string, string>) {
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/admin/owner/access", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.message || "A operação não foi concluída.");
      setNotice({ type: "success", text: result.message || "Alteração guardada." });
      await load();
    } catch (error) {
      setNotice({ type: "error", text: error instanceof Error ? error.message : "Erro inesperado." });
    } finally {
      setBusy(false);
    }
  }

  async function assign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email.trim() || !roleId) return;
    await mutate({ action: "ASSIGN", email: email.trim(), roleId });
    setEmail("");
  }

  return (
    <DynamicBackground>
      <AppShell>
        <main className="mx-auto w-full max-w-7xl space-y-8 pb-12">
          <header className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[10px] uppercase tracking-[0.28em] text-[#E5B84B]/75">MARKA · Owner Control Center</p>
              <h1 className="mt-2 text-3xl font-semibold tracking-tight text-[var(--theme-text)]">Acessos e equipa</h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--theme-text)]/50">
                Delegue responsabilidades sem partilhar a conta do proprietário. Cada perfil tem permissões próprias e todas as alterações ficam registadas.
              </p>
            </div>
            <a href="/app/owner" className="rounded-full border border-[var(--theme-border)] px-4 py-2 text-xs text-[var(--theme-text)]/70 transition hover:border-[#E5B84B]/50 hover:text-[#E5B84B]">
              ← Voltar ao Owner Console
            </a>
          </header>

          {notice && (
            <div role="status" className={`rounded-xl border px-4 py-3 text-sm ${notice.type === "success" ? "border-emerald-500/20 bg-emerald-500/[0.06] text-emerald-300" : "border-rose-500/20 bg-rose-500/[0.06] text-rose-300"}`}>
              {notice.text}
            </div>
          )}

          {!loading && data && data.roles.length === 0 && (
            <section className="rounded-2xl border border-[#E5B84B]/35 bg-[#E5B84B]/[0.07] p-5 sm:p-6" aria-live="polite">
              <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E5B84B]">Configuração inicial necessária</p>
              <h2 className="mt-2 text-lg font-semibold text-[var(--theme-text)]">Os perfis operacionais ainda não existem</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--theme-text)]/65">
                Este é o motivo pelo qual ainda não aparecem perfis para atribuir. Cria agora os sete templates oficiais de acesso. A operação fica registada na auditoria e não concede privilégios de fundador a nenhum colaborador.
              </p>
              <button
                type="button"
                onClick={() => void mutate({ action: "SYNC_TEMPLATES" })}
                disabled={busy}
                className="mt-4 min-h-11 rounded-xl bg-[#E5B84B] px-5 py-3 text-xs font-semibold text-[#17130A] transition hover:bg-[#f0c65b] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {busy ? "A criar os perfis…" : "Criar os 7 perfis operacionais"}
              </button>
            </section>
          )}

          <section className="grid gap-5 xl:grid-cols-[1.25fr_0.75fr]">
            <div className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.045] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--theme-text)]/40">Delegação</p>
                  <h2 className="mt-2 text-lg font-semibold text-[var(--theme-text)]">Atribuir um perfil</h2>
                  <p className="mt-1 text-xs leading-5 text-[var(--theme-text)]/45">A pessoa precisa de ter uma conta MARKA activa. O acesso é criado apenas para a organização principal.</p>
                </div>
                <span className="rounded-full border border-[#E5B84B]/25 px-3 py-1 text-[10px] text-[#E5B84B]">Owner only</span>
              </div>
              <form onSubmit={assign} className="mt-6 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
                <label className="block">
                  <span className="mb-2 block text-[11px] text-[var(--theme-text)]/55">E-mail da conta MARKA</span>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="colaborador@exemplo.com"
                    className="h-11 w-full rounded-xl border border-[var(--theme-border)] bg-black/20 px-3 text-sm text-[var(--theme-text)] outline-none transition placeholder:text-[var(--theme-text)]/25 focus:border-[#E5B84B]/60"
                  />
                </label>
                <label className="block">
                  <span className="mb-2 block text-[11px] text-[var(--theme-text)]/55">Perfil de acesso</span>
                  <select
                    value={roleId}
                    onChange={(event) => setRoleId(event.target.value)}
                    disabled={!data?.roles.length}
                    className="h-11 w-full rounded-xl border border-[var(--theme-border)] bg-[#141417] px-3 text-sm text-[var(--theme-text)] outline-none focus:border-[#E5B84B]/60"
                  >
                    {data?.roles.map((role) => <option key={role.id} value={role.id}>{roleLabels[role.name] || role.name}</option>)}
                  </select>
                </label>
                <button
                  type="submit"
                  disabled={busy || loading || !data?.roles.length}
                  className="mt-auto h-11 rounded-xl bg-[#E5B84B] px-5 text-xs font-semibold text-[#17130A] transition hover:bg-[#f0c65b] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Atribuir acesso
                </button>
              </form>
              {!data?.roles.length && !loading && (
                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[#E5B84B]/30 bg-[#E5B84B]/[0.035] p-4">
                  <div>
                    <p className="text-sm font-medium text-[var(--theme-text)]">Perfis ainda não inicializados</p>
                    <p className="mt-1 text-xs text-[var(--theme-text)]/45">Sincronize os perfis seguros antes de atribuir acessos.</p>
                  </div>
                  <button type="button" onClick={() => void mutate({ action: "SYNC_TEMPLATES" })} disabled={busy} className="rounded-full border border-[#E5B84B]/40 px-4 py-2 text-xs text-[#E5B84B] hover:bg-[#E5B84B]/10 disabled:opacity-40">
                    Inicializar perfis
                  </button>
                </div>
              )}
            </div>

            <aside className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.045] p-5 sm:p-6">
              <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--theme-text)]/40">Princípio de segurança</p>
              <h2 className="mt-2 text-lg font-semibold text-[var(--theme-text)]">Acesso mínimo necessário</h2>
              <ul className="mt-4 space-y-3 text-xs leading-5 text-[var(--theme-text)]/55">
                <li>• O proprietário mantém controlo exclusivo sobre a gestão de acessos.</li>
                <li>• Perfis operacionais não recebem privilégios de fundador ou superadministrador.</li>
                <li>• A leitura e a alteração são permissões separadas.</li>
                <li>• Revogar um perfil remove imediatamente essa atribuição no backend.</li>
                <li>• O acesso técnico a GitHub e Vercel é gerido fora da MARKA.</li>
              </ul>
            </aside>
          </section>

          <section className="space-y-4">
            <div className="flex items-end justify-between gap-4">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--theme-text)]/40">Matriz de permissões</p>
                <h2 className="mt-1 text-xl font-semibold text-[var(--theme-text)]">Perfis operacionais</h2>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <span className="text-xs tabular-nums text-[var(--theme-text)]/40">{data?.roles.length ?? 0} perfis</span>
                <button
                  type="button"
                  onClick={() => void mutate({ action: "SYNC_TEMPLATES" })}
                  disabled={busy || loading}
                  className="rounded-full border border-[#E5B84B]/35 px-4 py-2 text-[10px] font-medium text-[#E5B84B] transition hover:bg-[#E5B84B]/[0.08] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {busy ? "A sincronizar…" : "Sincronizar templates"}
                </button>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {data?.roles.map((role) => (
                <article key={role.id} className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.04] p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[var(--theme-text)]">{roleLabels[role.name] || role.name}</h3>
                      <p className="mt-1 text-xs leading-5 text-[var(--theme-text)]/45">{role.description}</p>
                    </div>
                    <span className="rounded-lg bg-[#E5B84B]/10 px-2 py-1 text-[10px] tabular-nums text-[#E5B84B]">{role.permissions.length}</span>
                  </div>
                  <ul className="mt-4 space-y-2 border-t border-[var(--theme-border)] pt-4">
                    {role.permissions.map((permission) => (
                      <li key={permission} className="flex gap-2 text-[11px] leading-4 text-[var(--theme-text)]/60">
                        <span className="text-[#E5B84B]">•</span>{permissionLabels[permission] || permission}
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.04]">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-[var(--theme-border)] px-5 py-4 sm:px-6">
              <div>
                <p className="text-[10px] uppercase tracking-[0.2em] text-[var(--theme-text)]/40">Equipa com acesso</p>
                <h2 className="mt-1 text-lg font-semibold text-[var(--theme-text)]">Colaboradores delegados</h2>
              </div>
              <span className="text-xs tabular-nums text-[var(--theme-text)]/40">{data?.staff.length ?? 0} pessoas</span>
            </div>
            {loading ? (
              <div className="px-6 py-12 text-center text-sm text-[var(--theme-text)]/40">A carregar acessos…</div>
            ) : !data?.staff.length ? (
              <div className="px-6 py-12 text-center">
                <p className="text-sm font-medium text-[var(--theme-text)]/75">Ainda não existem colaboradores delegados</p>
                <p className="mt-1 text-xs text-[var(--theme-text)]/40">Quando atribuir o primeiro perfil, a equipa aparecerá aqui.</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--theme-border)]">
                {data.staff.map((member) => (
                  <div key={member.id} className="flex flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[var(--theme-text)]">{member.name}</p>
                      <p className="mt-1 truncate text-xs text-[var(--theme-text)]/45">{member.email}</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {member.roles.map((role) => <span key={role} className="rounded-full border border-[#E5B84B]/20 px-2.5 py-1 text-[10px] text-[#E5B84B]">{roleLabels[role] || role}</span>)}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="text-[10px] text-[var(--theme-text)]/35">Desde {formatDate(member.assignedAt)}</span>
                      {member.roles.map((roleName) => {
                        const role = data.roles.find((item) => item.name === roleName);
                        return role ? (
                          <button key={role.id} type="button" disabled={busy} onClick={() => {
                            if (window.confirm(`Revogar o perfil "${roleLabels[roleName] || roleName}" de ${member.name}?`)) {
                              void mutate({ action: "REVOKE", userId: member.id, roleId: role.id });
                            }
                          }} className="rounded-full border border-rose-500/25 px-3 py-1.5 text-[10px] text-rose-300 transition hover:bg-rose-500/10 disabled:opacity-40">
                            Revogar {roleLabels[roleName] || roleName}
                          </button>
                        ) : null;
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
          <p className="text-[10px] text-[var(--theme-text)]/30">As alterações são aplicadas no backend e registadas no histórico de auditoria. Os dados são carregados sem cache.</p>
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
