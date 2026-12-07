import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";

const noStore = { "Cache-Control": "private, no-store, max-age=0" };
const serializeMinor = (value: bigint | null | undefined) => value?.toString() ?? "0";

export async function GET() {
  const auth = await authorizeAdminPermission("ADMIN_FINANCE_READ");
  if ("error" in auth) return auth.error;

  try {
    const organizationId = auth.organizationId;
    const vendorScope = { vendor: { organizationId } } as const;
    const [commissions, settlements, transactions, commissionTotals, settlementTotals, transactionTotals] =
      await Promise.all([
        prisma.commission.findMany({
          where: vendorScope,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true, orderId: true, vendorId: true, amountMinor: true, currency: true,
            rateBps: true, status: true, createdAt: true, updatedAt: true,
            vendor: { select: { name: true } },
            order: { select: { status: true, total: true, currency: true, createdAt: true } },
            transaction: { select: { id: true, status: true, reference: true } },
          },
        }),
        prisma.settlement.findMany({
          where: vendorScope,
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true, vendorId: true, amountMinor: true, currency: true, status: true,
            periodStart: true, periodEnd: true, providerReference: true, createdAt: true, updatedAt: true,
            vendor: { select: { name: true } },
            financialInstrument: { select: { provider: true, displayName: true, maskedValue: true, status: true } },
            reconciliation: { select: { id: true, provider: true, status: true, expectedMinor: true, actualMinor: true, differenceMinor: true, currency: true, reference: true, updatedAt: true } },
          },
        }),
        prisma.transaction.findMany({
          where: { vendor: { organizationId } },
          orderBy: { createdAt: "desc" },
          take: 100,
          select: {
            id: true, type: true, direction: true, status: true, amountMinor: true, currency: true,
            reference: true, referenceType: true, orderId: true, vendorId: true, context: true,
            createdAt: true, completedAt: true,
            vendor: { select: { name: true } },
          },
        }),
        prisma.commission.groupBy({
          by: ["status", "currency"],
          where: vendorScope,
          _count: { _all: true },
          _sum: { amountMinor: true },
        }),
        prisma.settlement.groupBy({
          by: ["status", "currency"],
          where: vendorScope,
          _count: { _all: true },
          _sum: { amountMinor: true },
        }),
        prisma.transaction.groupBy({
          by: ["status", "type", "currency"],
          where: { vendor: { organizationId } },
          _count: { _all: true },
          _sum: { amountMinor: true },
        }),
      ]);

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      currency: "AOA",
      scope: "MARKA_PLATFORM_VENDOR_RECORDS",
      totals: {
        commissions: commissionTotals.map((row) => ({
          status: row.status, currency: row.currency, count: row._count._all,
          amountMinor: serializeMinor(row._sum.amountMinor),
        })),
        settlements: settlementTotals.map((row) => ({
          status: row.status, currency: row.currency, count: row._count._all,
          amountMinor: serializeMinor(row._sum.amountMinor),
        })),
        transactions: transactionTotals.map((row) => ({
          status: row.status, type: row.type, currency: row.currency, count: row._count._all,
          amountMinor: serializeMinor(row._sum.amountMinor),
        })),
      },
      commissions: commissions.map((row) => ({
        ...row, amountMinor: serializeMinor(row.amountMinor),
        order: row.order ? { ...row.order, total: row.order.total.toString() } : null,
      })),
      settlements: settlements.map((row) => ({
        ...row, amountMinor: serializeMinor(row.amountMinor),
        reconciliation: row.reconciliation ? {
          ...row.reconciliation,
          expectedMinor: serializeMinor(row.reconciliation.expectedMinor),
          actualMinor: serializeMinor(row.reconciliation.actualMinor),
          differenceMinor: serializeMinor(row.reconciliation.differenceMinor),
        } : null,
      })),
      transactions: transactions.map((row) => ({ ...row, amountMinor: serializeMinor(row.amountMinor) })),
      limits: { commissions: 100, settlements: 100, transactions: 100 },
    }, { headers: noStore });
  } catch (error) {
    console.error("[MARKA_FINANCE_LEDGER]", error);
    return NextResponse.json(
      { message: "Não foi possível consultar o detalhe financeiro da MARKA." },
      { status: 503, headers: noStore },
    );
  }
}
