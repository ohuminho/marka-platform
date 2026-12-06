import { NextRequest, NextResponse } from "next/server";

import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { prisma } from "@/database/client/prisma";

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const STATUSES = ["ACTIVE", "PENDING_VERIFICATION", "SUSPENDED", "LOCKED", "DELETED"] as const;

export async function GET(request: NextRequest) {
  const auth = await authorizeAdminPermission("ADMIN_USERS_READ");
  if ("error" in auth) return auth.error;

  const params = request.nextUrl.searchParams;
  const q = params.get("q")?.trim().slice(0, 120) ?? "";
  const status = params.get("status") ?? "ALL";
  const page = Math.max(1, Math.min(10000, Number(params.get("page")) || 1));
  const pageSize = Math.max(10, Math.min(50, Number(params.get("pageSize")) || 20));

  if (status !== "ALL" && !STATUSES.includes(status as (typeof STATUSES)[number])) {
    return NextResponse.json({ message: "Filtro de estado inválido." }, { status: 400, headers: NO_STORE });
  }

  const where = {
    ...(status !== "ALL" ? { status: status as (typeof STATUSES)[number] } : {}),
    ...(q ? {
      OR: [
        { name: { contains: q, mode: "insensitive" as const } },
        { email: { contains: q, mode: "insensitive" as const } },
        { profile: { is: { phone: { contains: q, mode: "insensitive" as const } } } },
      ],
    } : {}),
  };

  try {
    const [total, users] = await Promise.all([
      prisma.user.count({ where }),
      prisma.user.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true, name: true, email: true, status: true, isFounder: true,
          emailVerifiedAt: true, phoneVerifiedAt: true, lastLoginAt: true, createdAt: true,
          profile: { select: { phone: true, countryCode: true, avatarUrl: true } },
          _count: { select: { sessions: true, vendors: true, orders: true } },
        },
      }),
    ]);

    return NextResponse.json({
      data: users.map(({ _count, ...user }) => ({
        ...user,
        activity: { sessions: _count.sessions, vendors: _count.vendors, orders: _count.orders },
      })),
      pagination: { page, pageSize, total, pages: Math.ceil(total / pageSize) },
      generatedAt: new Date().toISOString(),
    }, { headers: NO_STORE });
  } catch (error) {
    console.error("[MARKA_ADMIN_USERS_LIST]", error);
    return NextResponse.json({ message: "Não foi possível consultar os utilizadores." }, { status: 503, headers: NO_STORE });
  }
}

export async function PATCH(request: NextRequest) {
  const auth = await authorizeAdminPermission("ADMIN_USERS_MANAGE");
  if ("error" in auth) return auth.error;

  let body: { userId?: string; status?: string; reason?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "Pedido inválido." }, { status: 400, headers: NO_STORE });
  }

  const userId = body.userId?.trim();
  const nextStatus = body.status;
  const reason = body.reason?.trim();

  if (!userId || !["ACTIVE", "SUSPENDED"].includes(nextStatus ?? "") || !reason || reason.length < 8 || reason.length > 500) {
    return NextResponse.json({ message: "Indique a conta, o estado permitido e um motivo entre 8 e 500 caracteres." }, { status: 400, headers: NO_STORE });
  }
  if (userId === auth.userId) {
    return NextResponse.json({ message: "Não pode alterar o estado da sua própria conta por este módulo." }, { status: 409, headers: NO_STORE });
  }

  try {
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, status: true, isFounder: true },
    });
    if (!target) return NextResponse.json({ message: "Utilizador não encontrado." }, { status: 404, headers: NO_STORE });
    if (target.isFounder) return NextResponse.json({ message: "A conta do fundador está protegida contra gestão operacional." }, { status: 403, headers: NO_STORE });
    if (target.status === "DELETED" || target.status === "LOCKED" || target.status === "PENDING_VERIFICATION") {
      return NextResponse.json({ message: "Este estado exige um fluxo especializado e não pode ser alterado aqui." }, { status: 409, headers: NO_STORE });
    }
    if (target.status === nextStatus) {
      return NextResponse.json({ message: "A conta já se encontra nesse estado." }, { status: 409, headers: NO_STORE });
    }

    const requestHeaders = request.headers;
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: nextStatus as "ACTIVE" | "SUSPENDED" } });
      await tx.auditLog.create({
        data: {
          actorUserId: auth.userId,
          actorType: "ADMIN",
          organizationId: auth.organizationId,
          action: nextStatus === "SUSPENDED" ? "ADMIN_USER_SUSPENDED" : "ADMIN_USER_REACTIVATED",
          entityType: "USER",
          entityId: userId,
          ipAddress: requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
          userAgent: requestHeaders.get("user-agent"),
          metadata: { reason, previousStatus: target.status, nextStatus },
        },
      });
    });

    return NextResponse.json({ success: true, userId, status: nextStatus }, { headers: NO_STORE });
  } catch (error) {
    console.error("[MARKA_ADMIN_USER_STATUS]", error);
    return NextResponse.json({ message: "Não foi possível actualizar o estado da conta." }, { status: 503, headers: NO_STORE });
  }
}
