import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET() {
  const auth = await authorizeAdminPermission("ADMIN_REPORTS_READ");
  if ("error" in auth) return auth.error;

  try {
    const now = new Date();
    const from = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const [
      users, newUsers, vendors, newVendors, products, newProducts,
      orders, newOrders, rides, newRides, transactions, newTransactions,
      auditEvents, criticalSecurityEvents, orderStatuses, vendorStatuses,
      rideStatuses, transactionStatuses, recentAudit, recentSecurityEvents,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { createdAt: { gte: from } } }),
      prisma.vendor.count(),
      prisma.vendor.count({ where: { createdAt: { gte: from } } }),
      prisma.product.count(),
      prisma.product.count({ where: { createdAt: { gte: from } } }),
      prisma.order.count(),
      prisma.order.count({ where: { createdAt: { gte: from } } }),
      prisma.mobilityRide.count(),
      prisma.mobilityRide.count({ where: { createdAt: { gte: from } } }),
      prisma.transaction.count(),
      prisma.transaction.count({ where: { createdAt: { gte: from } } }),
      prisma.auditLog.count({ where: { createdAt: { gte: from } } }),
      prisma.securityEvent.count({ where: { severity: "CRITICAL", createdAt: { gte: from } } }),
      prisma.order.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.vendor.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.mobilityRide.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.transaction.groupBy({ by: ["status"], _count: { _all: true } }),
      prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: 12,
        select: {
          id: true, action: true, entityType: true, entityId: true, createdAt: true,
          actor: { select: { name: true } },
        },
      }),
      prisma.securityEvent.findMany({
        where: { createdAt: { gte: from } },
        orderBy: { createdAt: "desc" },
        take: 10,
        select: {
          id: true, type: true, severity: true, createdAt: true,
          actor: { select: { name: true } },
        },
      }),
    ]);

    const statusMap = (rows: Array<{ status: string; _count: { _all: number } }>) =>
      Object.fromEntries(rows.map((row) => [row.status, row._count._all]));

    return NextResponse.json({
      generatedAt: now.toISOString(),
      period: { from: from.toISOString(), to: now.toISOString(), days: 30 },
      metrics: {
        users: { total: users, last30Days: newUsers },
        vendors: { total: vendors, last30Days: newVendors },
        products: { total: products, last30Days: newProducts },
        orders: { total: orders, last30Days: newOrders },
        mobilityRides: { total: rides, last30Days: newRides },
        transactions: { total: transactions, last30Days: newTransactions },
        auditEventsLast30Days: auditEvents,
        criticalSecurityEventsLast30Days: criticalSecurityEvents,
      },
      statuses: {
        orders: statusMap(orderStatuses),
        vendors: statusMap(vendorStatuses),
        mobilityRides: statusMap(rideStatuses),
        transactions: statusMap(transactionStatuses),
      },
      recentAudit: recentAudit.map((event) => ({
        id: event.id,
        action: event.action,
        entityType: event.entityType,
        entityId: event.entityId,
        createdAt: event.createdAt.toISOString(),
        actorName: event.actor?.name ?? "Sistema",
      })),
      recentSecurityEvents: recentSecurityEvents.map((event) => ({
        id: event.id,
        type: event.type,
        severity: event.severity,
        createdAt: event.createdAt.toISOString(),
        actorName: event.actor?.name ?? "Sistema",
      })),
      definitions: {
        period: "Últimos 30 dias, calculados a partir do momento da consulta.",
        transactions: "Contagem de registos de transacção; não representa receita, volume liquidado ou fundos detidos pela MARKA.",
        security: "Conta apenas eventos de severidade CRITICAL criados no período.",
        audit: "Actividade administrativa recente; não inclui endereços IP, agentes de utilizador nem metadata privada.",
      },
      source: "MARKA_PRIMARY_DATABASE",
    }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("[MARKA_ADMIN_REPORTS]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json(
      { message: "Não foi possível gerar os relatórios administrativos." },
      { status: 503, headers: { "Cache-Control": "private, no-store" } },
    );
  }
}
