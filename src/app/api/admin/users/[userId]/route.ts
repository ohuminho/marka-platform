import { NextResponse } from "next/server";

import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { prisma } from "@/database/client/prisma";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };

export async function GET(
  _request: Request,
  context: { params: Promise<{ userId: string }> },
) {
  const auth = await authorizeAdminPermission("ADMIN_USERS_READ");
  if ("error" in auth) return auth.error;

  const { userId } = await context.params;
  if (!userId || userId.length > 128) {
    return NextResponse.json({ message: "Identificador de conta inválido." }, { status: 400, headers: NO_STORE });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true, name: true, email: true, role: true, isFounder: true, status: true,
        emailVerifiedAt: true, phoneVerifiedAt: true, lastLoginAt: true, createdAt: true, updatedAt: true,
        profile: { select: { displayName: true, phone: true, countryCode: true, locale: true, timezone: true, avatarUrl: true, createdAt: true, updatedAt: true } },
        sessions: {
          orderBy: { createdAt: "desc" }, take: 8,
          select: { id: true, createdAt: true, lastSeenAt: true, expiresAt: true, revokedAt: true, userAgent: true },
        },
        orders: {
          orderBy: { createdAt: "desc" }, take: 12,
          select: { id: true, status: true, total: true, currency: true, createdAt: true, updatedAt: true, items: { select: { quantity: true, subtotal: true } } },
        },
        vendors: {
          orderBy: { createdAt: "desc" }, take: 8,
          select: { id: true, name: true, businessType: true, status: true, verified: true, createdAt: true, store: { select: { name: true, status: true } } },
        },
        roles: {
          where: { organizationId: auth.organizationId, role: { status: "ACTIVE" } },
          select: { createdAt: true, role: { select: { name: true, description: true, permissions: { select: { permission: { select: { action: true } } } } } } },
        },
      },
    });
    if (!user) return NextResponse.json({ message: "Utilizador não encontrado." }, { status: 404, headers: NO_STORE });

    const [transactions, auditHistory, securityHistory, riskSignals] = await Promise.all([
      prisma.transaction.findMany({
        where: { actorUserId: userId },
        orderBy: { createdAt: "desc" }, take: 12,
        select: { id: true, reference: true, type: true, direction: true, status: true, amountMinor: true, currency: true, createdAt: true },
      }),
      prisma.auditLog.findMany({
        where: { entityType: "USER", entityId: userId },
        orderBy: { createdAt: "desc" }, take: 12,
        select: { id: true, action: true, actorType: true, createdAt: true, metadata: true, actor: { select: { name: true, email: true } } },
      }),
      prisma.securityEvent.findMany({
        where: { actorUserId: userId },
        orderBy: { createdAt: "desc" }, take: 8,
        select: { id: true, type: true, severity: true, createdAt: true },
      }),
      prisma.riskSignal.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" }, take: 8,
        select: { id: true, type: true, score: true, status: true, source: true, reason: true, createdAt: true },
      }),
    ]);

    const { sessions, orders, vendors, roles, ...identity } = user;
    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      identity,
      activity: {
        sessions,
        orders: orders.map((order) => ({
          ...order,
          total: Number(order.total),
          items: order.items.map((item) => ({ quantity: item.quantity, subtotal: Number(item.subtotal) })),
        })),
        vendors,
        roles: roles.map((item) => ({
          assignedAt: item.createdAt,
          name: item.role.name,
          description: item.role.description,
          permissions: item.role.permissions.map((entry) => entry.permission.action),
        })),
        transactions: transactions.map((item) => ({ ...item, amountMinor: item.amountMinor.toString() })),
        auditHistory,
        securityHistory,
        riskSignals,
      },
    }, { headers: NO_STORE });
  } catch (error) {
    console.error("[MARKA_ADMIN_USER_DETAIL]", error);
    return NextResponse.json({ message: "Não foi possível carregar a ficha completa do utilizador." }, { status: 503, headers: NO_STORE });
  }
}
