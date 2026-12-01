import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/database/client/prisma";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { ComplianceService } from "@/services/compliance/compliance.service";

const schema = z.object({
  id: z.string().uuid(),
  status: z.enum(["VERIFIED", "REJECTED", "IN_REVIEW", "SUSPENDED"]),
  reason: z.string().trim().max(2000).optional(),
});

export async function GET() {
  const auth = await authorizeAdminPermission("ADMIN_COMPLIANCE_READ");
  if ("error" in auth) return auth.error;

  // Compliance reviewers need a complete queue, including personal KYC/KYD
  // profiles that have no organization membership. This endpoint is restricted
  // to authenticated platform administrators above.
  const profiles = await prisma.complianceProfile.findMany({
    include: { documents: true, cases: true },
    orderBy: [{ status: "asc" }, { updatedAt: "desc" }],
  });

  return NextResponse.json({
    currentUserId: auth.userId,
    profiles: profiles.map((profile) => ({
      id: profile.id,
      subjectType: profile.subjectType,
      subjectId: profile.subjectId,
      organizationId: profile.organizationId,
      status: profile.status,
      countryCode: profile.countryCode,
      submittedAt: profile.submittedAt?.toISOString() ?? null,
      verifiedAt: profile.verifiedAt?.toISOString() ?? null,
      expiresAt: profile.expiresAt?.toISOString() ?? null,
      rejectionReason: profile.rejectionReason,
      documents: profile.documents.map((document) => ({
        id: document.id,
        documentType: document.documentType,
        status: document.status,
        expiresAt: document.expiresAt?.toISOString() ?? null,
        rejectionReason: document.rejectionReason,
        selfAttested: Boolean(document.metadata && typeof document.metadata === "object" && !Array.isArray(document.metadata) && (document.metadata as Record<string, unknown>).selfAttested === true),
      })),
      cases: profile.cases.map((item) => ({
        id: item.id,
        status: item.status,
        reason: item.reason,
        decision: item.decision,
        notes: item.notes,
      })),
    })),
  });
}

export async function PATCH(request: Request) {
  const auth = await authorizeAdminPermission("ADMIN_COMPLIANCE_MANAGE");
  if ("error" in auth) return auth.error;
  const user = { id: auth.userId, isFounder: auth.isFounder };

  try {
    const input = schema.parse(await request.json());
    const profile = await prisma.complianceProfile.findUnique({
      where: { id: input.id },
      select: { id: true },
    });
    if (!profile) return NextResponse.json({ message: "Compliance profile not found." }, { status: 404 });

    const target = await prisma.complianceProfile.findUnique({
      where: { id: input.id },
      select: { subjectType: true, subjectId: true, organizationId: true, metadata: true },
    });
    const isOwnIdentity = ["KYC", "KYD"].includes(target?.subjectType ?? "") &&
      target?.organizationId === null && target.subjectId === user.id;
    if (isOwnIdentity && !user.isFounder) {
      return NextResponse.json(
        { message: "A tua própria identidade exige revisão independente. Apenas o fundador pode registar uma auto-declaração auditada." },
        { status: 403 },
      );
    }
    if (isOwnIdentity && input.status === "VERIFIED" && !input.reason?.trim()) {
      return NextResponse.json(
        { message: "A auto-declaração do fundador exige uma justificação explícita.", code: "FOUNDER_SELF_ATTESTATION_REASON_REQUIRED" },
        { status: 422 },
      );
    }

    if (input.status === "VERIFIED") {
      const verificationEvidence = await prisma.complianceProfile.findUnique({
        where: { id: input.id },
        include: { documents: true },
      });
      const documents = verificationEvidence?.documents ?? [];
      const hasCurrentVerifiedEvidence =
        documents.length > 0 &&
        documents.every(
          (document) =>
            document.status === "VERIFIED" &&
            (!document.expiresAt || document.expiresAt > new Date()),
        );
      const hasSelfAttestableEvidence =
        documents.length > 0 &&
        documents.every(
          (document) =>
            document.status !== "REJECTED" &&
            document.status !== "EXPIRED" &&
            (!document.expiresAt || document.expiresAt > new Date()),
        );
      const evidenceIsAcceptable = isOwnIdentity && user.isFounder
        ? hasSelfAttestableEvidence
        : hasCurrentVerifiedEvidence;
      if (!evidenceIsAcceptable) {
        return NextResponse.json(
          {
            message:
              "Verification blocked: at least one current identity document must be securely submitted and independently reviewed before this profile can be approved.",
            code: "VERIFICATION_EVIDENCE_REQUIRED",
          },
          { status: 422 },
        );
      }
    }

    const result = await new ComplianceService().review(
      input.id,
      input.status,
      user.id,
      input.reason,
    );

    if (isOwnIdentity && input.status === "VERIFIED") {
      const previous = target?.metadata && typeof target.metadata === "object" && !Array.isArray(target.metadata)
        ? target.metadata as Record<string, unknown>
        : {};
      await prisma.complianceProfile.update({
        where: { id: input.id },
        data: { metadata: ({
          ...previous,
          selfAttested: true,
          selfAttestedBy: user.id,
          selfAttestedAt: new Date().toISOString(),
          selfAttestationReason: input.reason!.trim(),
          reviewMode: "FOUNDER_SELF_ATTESTATION",
        } as Prisma.InputJsonObject) },
      });
    } else if (!isOwnIdentity && target?.metadata && typeof target.metadata === "object" && !Array.isArray(target.metadata)) {
      const previous = target.metadata as Record<string, unknown>;
      if (previous.selfAttested === true) {
        const { selfAttested, selfAttestedBy, selfAttestedAt, selfAttestationReason, reviewMode, ...remaining } = previous;
        await prisma.complianceProfile.update({ where: { id: input.id }, data: { metadata: remaining as Prisma.InputJsonObject } });
      }
    }

    return NextResponse.json({ profile: result, selfAttested: isOwnIdentity && input.status === "VERIFIED" });
  } catch (error) {
    console.error("[COMPLIANCE_REVIEW_ERROR]", error);
    return NextResponse.json({ message: "Unable to review compliance profile." }, { status: 400 });
  }
}
