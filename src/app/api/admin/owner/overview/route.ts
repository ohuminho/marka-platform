import { cookies } from "next/headers";
import { NextResponse } from "next/server";

import { AuthConfig } from "@/core/authentication/auth.config";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

export async function GET() {
  try {
    const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
    const session = token ? await new SessionService().validate(token) : null;

    if (!session) {
      return NextResponse.json(
        { message: "Autenticação necessária." },
        { status: 401, headers: NO_STORE_HEADERS },
      );
    }

    // The Owner Console is reserved for the platform founder.
    // Operational administrators do not inherit ownership privileges.
    if (!session.isFounder) {
      return NextResponse.json(
        { message: "Acesso reservado ao proprietário da MARKA." },
        { status: 403, headers: NO_STORE_HEADERS },
      );
    }

    const now = new Date();
    const [
      users,
      activeUsers,
      suspendedUsers,
      organizations,
      activeRoles,
      permissions,
      activeSessions,
      vendors,
      products,
      orders,
      mobilityRides,
      transactions,
      auditEvents,
      criticalSecurityEvents,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.user.count({ where: { status: "ACTIVE" } }),
      prisma.user.count({ where: { status: "SUSPENDED" } }),
      prisma.organization.count(),
      prisma.role.count({ where: { status: "ACTIVE" } }),
      prisma.permission.count(),
      prisma.session.count({
        where: { revokedAt: null, expiresAt: { gt: now } },
      }),
      prisma.vendor.count(),
      prisma.product.count(),
      prisma.order.count(),
      prisma.mobilityRide.count(),
      prisma.transaction.count(),
      prisma.auditLog.count(),
      prisma.securityEvent.count({ where: { severity: "CRITICAL" } }),
    ]);

    return NextResponse.json(
      {
        generatedAt: now.toISOString(),
        accessLevel: "OWNER",
        metrics: {
          users,
          activeUsers,
          suspendedUsers,
          organizations,
          activeRoles,
          permissions,
          activeSessions,
          vendors,
          products,
          orders,
          mobilityRides,
          transactions,
          auditEvents,
          criticalSecurityEvents,
        },
      },
      { headers: NO_STORE_HEADERS },
    );
  } catch (error) {
    console.error("[MARKA_OWNER_OVERVIEW_ERROR]", error);
    return NextResponse.json(
      { message: "Não foi possível carregar o resumo administrativo." },
      { status: 503, headers: NO_STORE_HEADERS },
    );
  }
}
