import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { z } from "zod";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";


export async function GET() {
  const auth = await authorizeAdminPermission("ADMIN_STORE_CLAIMS_REVIEW");
  if ("error" in auth) return auth.error;
  const claims = await prisma.storeClaimRequest.findMany({
    include: {
      store: { select: { id: true, name: true, vendor: { select: { id: true, ownerId: true, name: true } } } },
      claimant: { select: { id: true, name: true, email: true, phoneVerifiedAt: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 250,
  });
  return NextResponse.json({
    claims: claims.map((claim) => ({
      id: claim.id, store: claim.store, claimant: { ...claim.claimant, phoneVerified: Boolean(claim.claimant.phoneVerifiedAt), phoneVerifiedAt: undefined },
      claimantName: claim.claimantName, claimantPhone: claim.claimantPhone, claimantEmail: claim.claimantEmail,
      businessType: claim.businessType, reason: claim.reason, status: claim.status,
      decisionNote: claim.decisionNote, createdAt: claim.createdAt.toISOString(),
    })),
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

const decisionSchema = z.object({
  claimId: z.string().uuid(),
  action: z.enum(["APPROVE", "REJECT"]),
  decisionNote: z.string().trim().max(2000).optional().default(""),
}).refine(
  (value) => value.action !== "REJECT" || value.decisionNote.length >= 8,
  { path: ["decisionNote"], message: "Indique um motivo com pelo menos 8 caracteres." },
);

export async function PATCH(request: Request) {
  const auth = await authorizeAdminPermission("ADMIN_STORE_CLAIMS_REVIEW");
  if ("error" in auth) return auth.error;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Decisão inválida.", errors: parsed.error.flatten().fieldErrors }, { status: 400 });

  const claim = await prisma.storeClaimRequest.findUnique({
    where: { id: parsed.data.claimId },
    include: { store: { include: { vendor: true } }, claimant: { select: { id: true } } },
  });
  if (!claim || claim.status !== "PENDING") return NextResponse.json({ message: "Pedido não encontrado ou já analisado." }, { status: 404 });

  const requestHeaders = await headers();
  const ipAddress = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null;
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null;

  try {
    await prisma.$transaction(async (tx) => {
      // Compare-and-set prevents two reviewers from deciding the same pending claim.
      const claimLock = await tx.storeClaimRequest.updateMany({
        where: { id: claim.id, status: "PENDING" },
        data: {
          status: parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED",
          reviewedBy: auth.user.id,
          reviewedAt: new Date(),
          decisionNote: parsed.data.decisionNote || null,
        },
      });
      if (claimLock.count !== 1) throw new Error("CLAIM_ALREADY_REVIEWED");

      if (parsed.data.action === "APPROVE") {
        const existingVendor = await tx.vendor.findFirst({ where: { ownerId: claim.claimantUserId }, select: { id: true } });
        if (existingVendor && existingVendor.id !== claim.store.vendor.id) {
          throw new Error("CLAIMANT_ALREADY_HAS_VENDOR");
        }

        const tenant = await tx.tenant.findUnique({ where: { key: "marka" }, select: { id: true } });
        if (!tenant) throw new Error("MARKA tenant is not initialized.");
        const isCompany = claim.businessType === "COMPANY";
        const slug = `store-claim-${claim.claimantUserId}`;
        const organization = await tx.organization.upsert({
          where: { slug },
          update: { name: claim.store.name, tenantId: tenant.id, type: isCompany ? "BUSINESS" : "VENDOR", status: "ACTIVE" },
          create: { tenantId: tenant.id, name: claim.store.name, slug, type: isCompany ? "BUSINESS" : "VENDOR", status: "ACTIVE" },
          select: { id: true },
        });
        await tx.organizationMembership.upsert({
          where: { organizationId_userId: { organizationId: organization.id, userId: claim.claimantUserId } },
          update: { status: "ACTIVE" },
          create: { organizationId: organization.id, userId: claim.claimantUserId, status: "ACTIVE" },
        });
        // The ownerId predicate is a second compare-and-set: separate pending
        // claims for the same store cannot both transfer its ownership.
        const ownershipTransfer = await tx.vendor.updateMany({
          where: { id: claim.store.vendor.id, ownerId: claim.store.vendor.ownerId },
          data: {
            ownerId: claim.claimantUserId,
            organizationId: organization.id,
            businessType: claim.businessType,
            status: "ACTIVE",
            verified: false,
          },
        });
        if (ownershipTransfer.count !== 1) throw new Error("STORE_OWNERSHIP_CHANGED");
        await tx.store.update({ where: { id: claim.storeId }, data: { status: "ACTIVE" } });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: auth.user.id, actorType: "ADMIN", organizationId: claim.store.vendor.organizationId,
          action: parsed.data.action === "APPROVE" ? "STORE_OWNERSHIP_TRANSFERRED" : "STORE_CLAIM_REJECTED",
          entityType: "Store", entityId: claim.storeId, ipAddress, userAgent,
          metadata: { claimId: claim.id, claimantUserId: claim.claimantUserId, decisionNote: parsed.data.decisionNote || null },
        },
      });
    });
    return NextResponse.json({
      success: true,
      status: parsed.data.action === "APPROVE" ? "APPROVED" : "REJECTED",
      message: parsed.data.action === "APPROVE" ? "Titularidade transferida. A loja continua pública e sem selo Verified até concluir a verificação." : "Pedido de reivindicação rejeitado.",
    });
  } catch (error) {
    if (error instanceof Error && error.message === "CLAIMANT_ALREADY_HAS_VENDOR") {
      return NextResponse.json({ message: "O requerente já administra outra loja. É necessária uma operação assistida de consolidação antes de transferir a titularidade.", code: "CLAIMANT_ALREADY_HAS_VENDOR" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "CLAIM_ALREADY_REVIEWED") {
      return NextResponse.json({ message: "Este pedido já foi analisado por outro operador. Atualize a lista para consultar a decisão.", code: "CLAIM_ALREADY_REVIEWED" }, { status: 409 });
    }
    if (error instanceof Error && error.message === "STORE_OWNERSHIP_CHANGED") {
      return NextResponse.json({ message: "A titularidade desta loja foi alterada por outra operação. O pedido não foi aprovado.", code: "STORE_OWNERSHIP_CHANGED" }, { status: 409 });
    }
    console.error("[STORE_CLAIM_REVIEW]", error);
    return NextResponse.json({ message: "Não foi possível concluir a revisão do pedido." }, { status: 500 });
  }
}
