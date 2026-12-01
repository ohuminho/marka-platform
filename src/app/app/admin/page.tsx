import DynamicBackground from "@/design-system/backgrounds/DynamicBackground";
import AppShell from "@/frontend/shell/AppShell";
import RoleContextSummary from "@/frontend/features/auth/components/RoleContextSummary";

export default function AdminPage() {
  return (
    <DynamicBackground>
      <AppShell>
        <main className="space-y-8">
          <RoleContextSummary />
          <header>
            <p className="text-[10px] uppercase tracking-[0.28em] text-[var(--theme-text)]/30">Administration</p>
            <h1 className="mt-2 text-3xl font-semibold text-[var(--theme-text)]">MARKA Admin Center</h1>
            <p className="mt-2 text-sm text-[var(--theme-text)]/45">Central entry point for platform administration and operational control.</p>
          </header>
          <section className="rounded-2xl border border-[#E5B84B]/25 bg-[#E5B84B]/[0.045] p-6">
            <p className="text-[10px] uppercase tracking-[0.24em] text-[#E5B84B]/75">Exclusive access</p>
            <h2 className="mt-2 text-xl font-semibold text-[var(--theme-text)]">Owner Console</h2>
            <p className="mt-2 max-w-2xl text-sm text-[var(--theme-text)]/45">Consolidated platform overview reserved for the MARKA founder, with direct access to the technical control services.</p>
            <a href="/app/admin/owner" className="mt-4 inline-flex rounded-full border border-[#E5B84B]/40 px-4 py-2 text-xs font-medium text-[#E5B84B] transition hover:bg-[#E5B84B]/10">Open Owner Console →</a>
          </section>
          <section className="grid gap-4 md:grid-cols-3">
            <a href="/app/admin/users" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Users</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Community administration.</p></a>
            <a href="/app/admin/mobility/drivers" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Driver Reviews</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Review licences, identity and vehicle documents.</p></a>
            <a href="/app/admin/compliance" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Compliance</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Identity, driver and business verification.</p></a>
            <a href="/app/admin/vendors" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Store Approvals</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Review and activate Marketplace stores.</p></a>
            <a href="/app/admin/delivery-agents" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Delivery Agents</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Delivery operations.</p></a>
            <a href="/app/admin/reports" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Reports</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Platform intelligence.</p></a>
            <a href="/app/admin/growth" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Growth Analytics</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Visitors, Marketplace activity and AI Core usage.</p></a>
            <a href="/app/admin/commercial-leads" className="rounded-2xl border border-[var(--theme-border)] bg-[var(--theme-surface-strong)]/[0.035] p-6"><p className="text-lg text-[var(--theme-text)]">Commercial Leads</p><p className="mt-2 text-sm text-[var(--theme-text)]/40">Partner, merchant, supplier and advertising enquiries.</p></a>
          </section>
        </main>
      </AppShell>
    </DynamicBackground>
  );
}
