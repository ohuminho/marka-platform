import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { AuthConfig } from "@/core/authentication/auth.config";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";

const roleTemplates = {
  SUPPORT_OPERATOR: ["ADMIN_USERS_READ", "ADMIN_LEADS_READ", "ADMIN_LEADS_MANAGE"],
  MARKETPLACE_OPERATOR: ["ADMIN_VENDORS_READ", "ADMIN_VENDORS_REVIEW", "ADMIN_STORE_CLAIMS_REVIEW", "ADMIN_ADS_READ", "ADMIN_ADS_MANAGE", "ADMIN_PRIVATE_PROFESSIONALS_REVIEW"],
  MOBILITY_OPERATOR: ["ADMIN_MOBILITY_READ", "ADMIN_MOBILITY_REVIEW", "ADMIN_FREIGHT_READ", "ADMIN_FREIGHT_MANAGE"],
  TRUST_OPERATOR: ["ADMIN_USERS_READ", "ADMIN_TRUST_READ", "ADMIN_TRUST_MANAGE"],
  ANALYST_READONLY: ["ADMIN_GROWTH_READ", "ADMIN_REPORTS_READ"],
  FINANCE_AUDITOR_READONLY: ["ADMIN_FINANCE_READ"],
  COMPLIANCE_REVIEWER: ["ADMIN_COMPLIANCE_READ", "ADMIN_COMPLIANCE_MANAGE"],
} as const;

const roleDescriptions: Record<keyof typeof roleTemplates, string> = {
  SUPPORT_OPERATOR: "Apoio ao cliente, pedidos comerciais e conformidade",
  MARKETPLACE_OPERATOR: "Lojas, anúncios, reivindicações e profissionais",
  MOBILITY_OPERATOR: "Motoristas, prestadores e operações de carga",
  TRUST_OPERATOR: "Confiança, segurança e moderação de contas",
  ANALYST_READONLY: "Consulta de indicadores e relatórios, sem alterações",
  FINANCE_AUDITOR_READONLY: "Consulta de controlos financeiros e liquidações, sem executar pagamentos",
  COMPLIANCE_REVIEWER: "Revisão de identidade e conformidade documental",
};

const NO_STORE = { "Cache-Control": "private, no-store, max-age=0" };
const deny = (message: string, status: number) =>
  NextResponse.json({ message }, { status, headers: NO_STORE });

async function requireFounder() {
  const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
  const session = token ? await new SessionService().validate(token) : null;
  if (!session) return { error: deny("Autenticação necessária.", 401) };
  if (!session.isFounder) return { error: deny("A gestão de acessos está reservada ao proprietário.", 403) };

  const organization = await prisma.organization.findFirst({
    where: { slug: "marka-platform", status: "ACTIVE" },
    select: { id: true },
  });
  if (!organization) return { error: deny("A organização principal da MARKA não está disponível.", 503) };
  return { userId: session.userId, organizationId: organization.id };
}

async function syncRoleTemplates(organizationId: string) {
  await prisma.$transaction(async (tx) => {
    const allActions = [...new Set(Object.values(roleTemplates).flat())];
    const permissionIds = new Map<string, string>();
    for (const action of allActions) {
      const permission = await tx.permission.upsert({
        where: { action },
        update: {},
        create: { action },
        select: { id: true },
      });
      permissionIds.set(action, permission.id);
    }

    for (const [name, actions] of Object.entries(roleTemplates) as Array<[keyof typeof roleTemplates, readonly string[]]>) {
      const role = await tx.role.upsert({
        where: { organizationId_name: { organizationId, name } },
        update: { description: roleDescriptions[name], status: "ACTIVE" },
        create: { organizationId, name, description: roleDescriptions[name], status: "ACTIVE" },
        select: { id: true },
      });
      await tx.rolePermission.deleteMany({
        where: { roleId: role.id, permission: { action: { notIn: [...actions] } } },
      });
      for (const action of actions) {
        const permissionId = permissionIds.get(action);
        if (!permissionId) continue;
        await tx.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: role.id, permissionId } },
          update: {},
          create: { roleId: role.id, permissionId },
        });
      }
    }

    const legacyAdminRole = await tx.role.findFirst({
      where: { organizationId, name: "ADMIN" },
      select: { id: true },
    });
    if (legacyAdminRole) {
      await tx.rolePermission.deleteMany({
        where: {
          roleId: legacyAdminRole.id,
          permission: {
            action: {
              in: [
                "PAYMENT_PROCESS",
                "WALLET_MANAGE",
                "SETTLEMENT_PAYOUT_EXECUTE",
                "SETTLEMENT_RECONCILIATION_EXECUTE",
                "SETTLEMENT_RECONCILIATION_RESOLVE",
              ],
            },
          },
        },
      });
    }
  });
}

export async function GET() {
  const auth = await requireFounder();
  if ("error" in auth) return auth.error;

  try {
    const [roles, assignments] = await Promise.all([
      prisma.role.findMany({
        where: { organizationId: auth.organizationId, name: { in: Object.keys(roleTemplates) }, status: "ACTIVE" },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          permissions: { select: { permission: { select: { action: true } } } },
        },
      }),
      prisma.userRole.findMany({
        where: { organizationId: auth.organizationId, role: { name: { in: Object.keys(roleTemplates) }, status: "ACTIVE" } },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          createdAt: true,
          role: { select: { id: true, name: true } },
          user: { select: { id: true, name: true, email: true, role: true, status: true, isFounder: true } },
        },
      }),
    ]);

    const uniqueAssignments = new Map<string, { user: { id: string; name: string; email: string; role: string; status: string; isFounder: boolean }; roles: string[]; since: Date }>();
    for (const assignment of assignments) {
      if (assignment.user.isFounder) continue;
      const current = uniqueAssignments.get(assignment.user.id) ?? {
        user: assignment.user,
        roles: [],
        since: assignment.createdAt,
      };
      current.roles.push(assignment.role.name);
      if (assignment.createdAt < current.since) current.since = assignment.createdAt;
      uniqueAssignments.set(assignment.user.id, current);
    }

    return NextResponse.json({
      generatedAt: new Date().toISOString(),
      roles: roles.map((role) => ({
        id: role.id,
        name: role.name,
        description: role.description,
        permissions: role.permissions.map((item) => item.permission.action),
      })),
      staff: [...uniqueAssignments.values()].map((item) => ({
        id: item.user.id,
        name: item.user.name,
        email: item.user.email,
        status: item.user.status,
        roles: [...new Set(item.roles)],
        assignedAt: item.since.toISOString(),
      })),
    }, { headers: NO_STORE });
  } catch (error) {
    console.error("[MARKA_OWNER_ACCESS_GET]", error);
    return deny("Não foi possível carregar a matriz de acessos.", 503);
  }
}

const mutationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("SYNC_TEMPLATES") }).strict(),
  z.object({
    action: z.literal("ASSIGN"),
    email: z.string().trim().email().max(254),
    roleId: z.string().uuid(),
  }).strict(),
  z.object({
    action: z.literal("REVOKE"),
    userId: z.string().uuid(),
    roleId: z.string().uuid(),
  }).strict(),
]);

export async function POST(request: Request) {
  const auth = await requireFounder();
  if ("error" in auth) return auth.error;

  const parsed = mutationSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ message: "Operação de acesso inválida.", errors: parsed.error.flatten().fieldErrors }, { status: 400, headers: NO_STORE });
  }

  try {
    if (parsed.data.action === "SYNC_TEMPLATES") {
      await syncRoleTemplates(auth.organizationId);
      await prisma.auditLog.create({
        data: {
          actorUserId: auth.userId,
          actorType: "USER",
          organizationId: auth.organizationId,
          action: "ADMIN_ROLE_TEMPLATES_SYNCHRONIZED",
          entityType: "Organization",
          entityId: auth.organizationId,
          metadata: { roleTemplates: Object.keys(roleTemplates) },
        },
      });
      return NextResponse.json({ success: true, message: "Perfis de acesso sincronizados." }, { headers: NO_STORE });
    }

    const role = await prisma.role.findFirst({
      where: {
        id: parsed.data.roleId,
        organizationId: auth.organizationId,
        status: "ACTIVE",
        name: { in: Object.keys(roleTemplates) },
      },
      select: { id: true, name: true },
    });
    if (!role) return deny("Perfil de acesso inválido.", 404);

    if (parsed.data.action === "ASSIGN") {
      const emailNormalized = parsed.data.email.trim().toLowerCase();
      const target = await prisma.user.findUnique({
        where: { emailNormalized },
        select: { id: true, email: true, name: true, status: true, role: true, isFounder: true },
      });
      if (!target || target.status !== "ACTIVE") return deny("Não existe uma conta activa com esse endereço de e-mail.", 404);
      if (target.isFounder || ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"].includes(target.role.toUpperCase())) {
        return deny("Esta conta é privilegiada e não pode receber perfis operacionais por este fluxo.", 409);
      }
      if (target.id === auth.userId) return deny("O proprietário não pode atribuir perfis operacionais à própria conta.", 409);

      await prisma.$transaction(async (tx) => {
        await tx.organizationMembership.upsert({
          where: { organizationId_userId: { organizationId: auth.organizationId, userId: target.id } },
          update: { status: "ACTIVE" },
          create: { organizationId: auth.organizationId, userId: target.id, status: "ACTIVE" },
        });
        await tx.userRole.upsert({
          where: { userId_roleId_organizationId: { userId: target.id, roleId: role.id, organizationId: auth.organizationId } },
          update: {},
          create: { userId: target.id, roleId: role.id, organizationId: auth.organizationId },
        });
        await tx.auditLog.create({
          data: {
            actorUserId: auth.userId,
            actorType: "USER",
            organizationId: auth.organizationId,
            action: "ADMIN_ROLE_ASSIGNED",
            entityType: "User",
            entityId: target.id,
            metadata: { roleId: role.id, roleName: role.name, targetEmail: target.email },
          },
        });
      });
      return NextResponse.json({ success: true, message: "Perfil atribuído com sucesso." }, { headers: NO_STORE });
    }

    const target = await prisma.user.findUnique({
      where: { id: parsed.data.userId },
      select: { id: true, isFounder: true },
    });
    if (!target || target.isFounder || target.id === auth.userId) return deny("Conta protegida ou não encontrada.", 409);

    await prisma.$transaction(async (tx) => {
      const removed = await tx.userRole.deleteMany({
        where: { userId: target.id, roleId: role.id, organizationId: auth.organizationId },
      });
      if (removed.count !== 1) throw new Error("ROLE_ASSIGNMENT_NOT_FOUND");
      await tx.auditLog.create({
        data: {
          actorUserId: auth.userId,
          actorType: "USER",
          organizationId: auth.organizationId,
          action: "ADMIN_ROLE_REVOKED",
          entityType: "User",
          entityId: target.id,
          metadata: { roleId: role.id, roleName: role.name },
        },
      });
    });
    return NextResponse.json({ success: true, message: "Acesso revogado." }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof Error && error.message === "ROLE_ASSIGNMENT_NOT_FOUND") return deny("Este perfil já não está atribuído.", 404);
    console.error("[MARKA_OWNER_ACCESS_POST]", error);
    return deny("Não foi possível actualizar os acessos.", 503);
  }
}
