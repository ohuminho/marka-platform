import { cookies } from "next/headers";
import { NextRequest } from "next/server";

import { prisma } from "@/database/client/prisma";
import { AuthConfig } from "@/core/authentication/auth.config";
import {
  SessionService,
} from "@/core/auth/sessions/session.service";
import {
  authorizationService,
} from "@/core/authorization/authorization.service";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, private",
};

export async function GET(
  request: NextRequest
) {
  try {
    const cookieStore =
      await cookies();

    const token =
      cookieStore.get(
        AuthConfig.cookies.name
      )?.value;

    if (!token) {
      return Response.json(
        { user: null },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const sessionService =
      new SessionService();

    const session =
      await sessionService.validate(
        token
      );

    if (!session) {
      return Response.json(
        { user: null },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const requestedOrganizationId =
      request.nextUrl.searchParams.get(
        "organizationId"
      ) ?? undefined;

    const user =
      await prisma.user.findUnique({
        where: {
          id: session.userId,
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          isFounder: true,
          status: true,
          emailVerifiedAt: true,

          profile: {
            select: {
              displayName: true,
              phone: true,
              avatarUrl: true,
              countryCode: true,
              locale: true,
              timezone: true,
            },
          },

          memberships: {
            where: {
              status: "ACTIVE",
              organization: {
                status: "ACTIVE",
              },
            },

            select: {
              organizationId: true,

              organization: {
                select: {
                  id: true,
                  name: true,
                  slug: true,
                },
              },
            },
          },
        },
      });

    if (!user) {
      await sessionService.revoke(
        token
      );

      return Response.json(
        { user: null },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    if (
      user.status === "SUSPENDED" ||
      user.status === "LOCKED" ||
      user.status === "DELETED" ||
      user.status ===
        "PENDING_VERIFICATION"
    ) {
      await sessionService.revoke(
        token
      );

      return Response.json(
        { user: null },
        { status: 401, headers: NO_STORE_HEADERS }
      );
    }

    const verifiedIdentityProfile = await prisma.complianceProfile.findFirst({
      where: {
        subjectType: "KYC",
        subjectId: user.id,
        organizationId: null,
        status: "VERIFIED",
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      },
      include: {
        documents: {
          select: { status: true, expiresAt: true },
        },
      },
      orderBy: { updatedAt: "desc" },
    });
    const now = new Date();
    const isIdentityVerified = Boolean(
      verifiedIdentityProfile &&
      verifiedIdentityProfile.documents.length > 0 &&
      verifiedIdentityProfile.documents.every(
        (document) =>
          document.status === "VERIFIED" &&
          (!document.expiresAt || document.expiresAt > now),
      ),
    );

    const membershipOrganizationIds =
      user.memberships.map(
        (membership) =>
          membership.organizationId
      );

    const platformMembership = user.memberships.find(
      (membership) => membership.organization.slug === "marka-platform",
    );
    const delegatedAdminAssignment = platformMembership
      ? await prisma.userRole.findFirst({
          where: {
            userId: user.id,
            organizationId: platformMembership.organizationId,
            role: {
              status: "ACTIVE",
              name: {
                in: [
                  "SUPPORT_OPERATOR",
                  "MARKETPLACE_OPERATOR",
                  "MOBILITY_OPERATOR",
                  "TRUST_OPERATOR",
                  "ANALYST_READONLY",
                  "FINANCE_AUDITOR_READONLY",
                  "COMPLIANCE_REVIEWER",
                ],
              },
            },
          },
          select: { id: true },
        })
      : null;

    const organizationId =
      requestedOrganizationId &&
      membershipOrganizationIds.includes(requestedOrganizationId)
        ? requestedOrganizationId
        : delegatedAdminAssignment && platformMembership
          ? platformMembership.organizationId
          : user.memberships[0]?.organizationId;

    const authorization =
      await authorizationService.authorize(
        {
          userId: user.id,
          organizationId,
        }
      );

    if (
      !authorization.allowed ||
      !authorization.organizationId
    ) {
      return Response.json(
        {
          user: {
            id: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            isFounder: user.isFounder,
            isIdentityVerified,
            status: user.status,
            emailVerifiedAt:
              user.emailVerifiedAt,
            profile: user.profile,
          },

          session: {
            id: session.id,
            expiresAt: session.expiresAt,
            createdAt: session.createdAt,
            lastSeenAt: session.lastSeenAt,
          },

          organizations:
            user.memberships.map(
              (membership) =>
                membership.organization
            ),

          authorization: {
            organizationId: undefined,
            roles: [],
            permissions: [],
          },
        },
        {
          headers: NO_STORE_HEADERS,
        }
      );
    }

    return Response.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        isFounder: user.isFounder,
        isIdentityVerified,
        status: user.status,
        emailVerifiedAt:
          user.emailVerifiedAt,
        profile: user.profile,
      },

      session: {
        id: session.id,
        expiresAt:
          session.expiresAt,
        createdAt:
          session.createdAt,
        lastSeenAt:
          session.lastSeenAt,
      },

      organizations:
        user.memberships.map(
          (membership) =>
            membership.organization
        ),

      authorization: {
        organizationId:
          authorization.organizationId,
        roles:
          authorization.roles,
        permissions:
          authorization.permissions,
      },
    }, {
      headers: NO_STORE_HEADERS,
    });
  } catch (error) {
    console.error(
      "[AUTH_ME_ERROR]",
      error
    );

    return Response.json(
      { user: null },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }
}
