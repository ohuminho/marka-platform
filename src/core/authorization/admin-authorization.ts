import { cookies, headers } from "next/headers";
import { NextResponse } from "next/server";

import { AuthConfig } from "@/core/authentication/auth.config";
import { SessionService } from "@/core/auth/sessions/session.service";
import { authorizationService } from "@/core/authorization/authorization.service";
import { prisma } from "@/database/client/prisma";

export const ADMIN_PERMISSIONS = [
  "ADMIN_USERS_READ",
  "ADMIN_USERS_MANAGE",
  "ADMIN_VENDORS_READ",
  "ADMIN_VENDORS_REVIEW",
  "ADMIN_STORE_CLAIMS_REVIEW",
  "ADMIN_MOBILITY_READ",
  "ADMIN_MOBILITY_REVIEW",
  "ADMIN_FREIGHT_READ",
  "ADMIN_FREIGHT_MANAGE",
  "ADMIN_ADS_READ",
  "ADMIN_ADS_MANAGE",
  "ADMIN_GROWTH_READ",
  "ADMIN_REPORTS_READ",
  "ADMIN_LEADS_READ",
  "ADMIN_LEADS_MANAGE",
  "ADMIN_TRUST_READ",
  "ADMIN_TRUST_MANAGE",
  "ADMIN_PRIVATE_PROFESSIONALS_REVIEW",
  "ADMIN_AUTOMATION_RUN",
  "ADMIN_COMPLIANCE_READ",
  "ADMIN_COMPLIANCE_MANAGE",
  "ADMIN_FINANCE_READ",
  "ADMIN_SUPPORT_READ",
  "ADMIN_SUPPORT_MANAGE",
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number];

type AuthorizationOptions = {
  scope?: "platform" | "selected-organization";
  organizationId?: string;
};

export type AdminAuthorization =
  | { error: NextResponse }
  | { userId: string; user: { id: string }; admin: { id: string }; session: Awaited<ReturnType<SessionService["validate"]>>; organizationId: string; isFounder: boolean };

const deny = (message: string, status: number) =>
  NextResponse.json({ message }, {
    status,
    headers: { "Cache-Control": "private, no-store, max-age=0" },
  });

/**
 * Central server-side gate for delegated MARKA administration.
 * Founder access remains independent from staff RBAC. Staff permissions are
 * always evaluated against an active organization membership.
 */
export async function authorizeAdminPermission(
  permission: AdminPermission,
  options: AuthorizationOptions = {},
): Promise<AdminAuthorization> {
  const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
  if (!token) return { error: deny("Autenticação necessária.", 401) };

  const session = await new SessionService().validate(token);
  if (!session) return { error: deny("Sessão inválida.", 401) };

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: { id: true, status: true, isFounder: true },
  });
  if (!user || user.status !== "ACTIVE") {
    return { error: deny("Conta inactiva ou sem autorização.", 403) };
  }

  const requestHeaders = await headers();
  const requestedOrganizationId =
    options.organizationId?.trim() || requestHeaders.get("x-organization-id")?.trim() || undefined;

  const platformOrganization = await prisma.organization.findFirst({
    where: { slug: "marka-platform", status: "ACTIVE" },
    select: { id: true },
  });
  if (!platformOrganization) {
    return { error: deny("A organização principal da MARKA não está disponível.", 403) };
  }

  const organization = options.scope === "selected-organization"
    ? requestedOrganizationId
      ? await prisma.organization.findFirst({
          where: {
            id: requestedOrganizationId,
            status: "ACTIVE",
            tenant: { key: "marka" },
          },
          select: { id: true },
        })
      : null
    : platformOrganization;

  if (!organization) {
    return {
      error: deny(
        options.scope === "selected-organization"
          ? "Seleccione uma organização activa da MARKA."
          : "A organização principal da MARKA não está disponível.",
        403,
      ),
    };
  }

  if (user.isFounder) {
    return { userId: user.id, user: { id: user.id }, admin: { id: user.id }, session, organizationId: organization.id, isFounder: true };
  }

  const hasMembership = await prisma.organizationMembership.findFirst({
    where: {
      userId: user.id,
      organizationId: platformOrganization.id,
      status: "ACTIVE",
    },
    select: { id: true },
  });
  if (!hasMembership) {
    return { error: deny("Não tem acesso a esta organização.", 403) };
  }

  const allowed = await authorizationService.hasPermission(
    user.id,
    permission,
    platformOrganization.id,
  );
  if (!allowed) {
    return { error: deny("Não tem permissão para executar esta operação.", 403) };
  }

  return { userId: user.id, user: { id: user.id }, admin: { id: user.id }, session, organizationId: organization.id, isFounder: false };
}
