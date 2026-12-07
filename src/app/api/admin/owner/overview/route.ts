import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { AuthConfig } from "@/core/authentication/auth.config";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";

const NO_STORE_HEADERS = { "Cache-Control": "no-store, private" };

export async function GET() {
  try {
    const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
    const session = token ? await new SessionService().validate(token) : null;
    if (!session) return NextResponse.json({ message: "Autenticação necessária." }, { status: 401, headers: NO_STORE_HEADERS });
    if (!session.isFounder) return NextResponse.json({ message: "Acesso reservado ao proprietário da MARKA." }, { status: 403, headers: NO_STORE_HEADERS });

    const now = new Date();
    const pendingStatuses = ["PENDING", "CONFIRMED", "PROCESSING", "SHIPPED"] as const;
    const [
      users, activeUsers, suspendedUsers, organizations, vendors, products, orders,
      pendingOrders, completedOrders, pendingOrderValue, completedSalesValue,
      activeSessions, mobilityRides, transactions, auditEvents, criticalSecurityEvents,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: "ACTIVE" } }),
      prisma.user.count({ where: { status: "SUSPENDED" } }),
      prisma.organization.count(),
      prisma.vendor.count(),
      prisma.product.count(),
      prisma.order.count(),
      prisma.order.count({ where: { status: { in: [...pendingStatuses] } } }),
      prisma.order.count({ where: { status: "DELIVERED" } }),
      prisma.order.aggregate({ where: { status: { in: [...pendingStatuses] } }, _sum: { total: true } }),
      prisma.order.aggregate({ where: { status: "DELIVERED" }, _sum: { total: true } }),
      prisma.session.count({ where: { revokedAt: null, expiresAt: { gt: now } } }),
      prisma.mobilityRide.count(),
      prisma.transaction.count(),
      prisma.auditLog.count(),
      prisma.securityEvent.count({ where: { severity: "CRITICAL" } }),
    ]);

    return NextResponse.json({
      generatedAt: now.toISOString(),
      accessLevel: "OWNER",
      currency: "AOA",
      metrics: {
        users, activeUsers, suspendedUsers, organizations, vendors, products, orders,
        pendingOrders, completedOrders,
        pendingOrderValue: Number(pendingOrderValue._sum.total ?? 0),
        completedSalesValue: Number(completedSalesValue._sum.total ?? 0),
        activeSessions, mobilityRides, transactions, auditEvents, criticalSecurityEvents,
      },
    }, { headers: NO_STORE_HEADERS });
  } catch (error) {
    console.error("[MARKA_OWNER_OVERVIEW_ERROR]", error);
    return NextResponse.json({ message: "Não foi possível carregar o resumo administrativo." }, { status: 503, headers: NO_STORE_HEADERS });
  }
}
