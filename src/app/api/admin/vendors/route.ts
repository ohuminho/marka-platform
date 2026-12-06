import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { z } from "zod";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";

const decisionSchema = z.object({
  vendorId: z.string().uuid(),
  status: z.enum(["ACTIVE", "SUSPENDED", "CLOSED"]),
  reason: z.string().trim().max(2000).optional(),
}).refine(
  (value) => value.status === "ACTIVE" || (value.reason?.length ?? 0) >= 8,
  { path: ["reason"], message: "Indique um motivo com pelo menos 8 caracteres." },
);


export async function GET() {
  const auth = await authorizeAdminPermission("ADMIN_VENDORS_READ");
  if ("error" in auth) return auth.error;
  const vendors = await prisma.vendor.findMany({
    include: {
      owner: { select: { id: true, name: true, email: true, phoneVerifiedAt: true } },
      organization: { select: { id: true, name: true } },
      store: { select: { id: true, name: true, status: true } },
    },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 250,
  });
  return NextResponse.json({
    vendors: vendors.map((vendor) => ({
      id: vendor.id, name: vendor.name, businessType: vendor.businessType, phone: vendor.phone,
      country: vendor.country, status: vendor.status, verified: vendor.verified,
      createdAt: vendor.createdAt.toISOString(),
      owner: { ...vendor.owner, phoneVerified: Boolean(vendor.owner.phoneVerifiedAt), phoneVerifiedAt: undefined },
      organization: vendor.organization, store: vendor.store,
    })),
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export async function PATCH(request: Request) {
  const auth = await authorizeAdminPermission("ADMIN_VENDORS_REVIEW");
  if ("error" in auth) return auth.error;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Decisão inválida.", errors: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { vendorId, status, reason } = parsed.data;
  if (status !== "ACTIVE" && (reason?.trim().length ?? 0) < 8) {
    return NextResponse.json({ message: "Indique um motivo com pelo menos 8 caracteres." }, { status: 422 });
  }

  const vendor = await prisma.vendor.findUnique({
    where: { id: vendorId },
    include: { store: true, owner: { select: { id: true, phoneVerifiedAt: true } } },
  });
  if (!vendor) return NextResponse.json({ message: "Candidatura de loja não encontrada." }, { status: 404 });

  const identityLevel: "BUSINESS_VERIFIED" | "IDENTITY_VERIFIED" | "LIMITED_PHONE_VERIFIED" | null = null;

  const requestHeaders = await headers();
  const ipAddress = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null;
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null;
  try {
    await prisma.$transaction(async (tx) => {
      // Compare-and-set avoids overwriting a newer moderation decision.
      const vendorUpdate = await tx.vendor.updateMany({
        where: { id: vendor.id, status: vendor.status },
        data: { status },
      });
      if (vendorUpdate.count !== 1) throw new Error("VENDOR_STATUS_CHANGED");
      if (vendor.store) {
        await tx.store.update({
          where: { id: vendor.store.id },
          data: { status: status === "ACTIVE" ? "ACTIVE" : status === "SUSPENDED" ? "SUSPENDED" : "INACTIVE" },
        });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: auth.user.id, actorType: "ADMIN", organizationId: vendor.organizationId,
          action: status === "ACTIVE" ? "VENDOR_APPROVED" : status === "SUSPENDED" ? "VENDOR_SUSPENDED" : "VENDOR_REJECTED",
          entityType: "Vendor", entityId: vendor.id, ipAddress, userAgent,
          metadata: {
            status, reason: reason?.trim() || null, ownerId: vendor.ownerId,
            storeId: vendor.store?.id ?? null, verificationLevel: identityLevel,
            approvalMode: "MODERATION_ONLY",
          },
        },
      });
    });
    const message = status === "ACTIVE"
      ? "Loja ativada. O selo de verificação documental continua a ser um processo separado e opcional."
      : status === "SUSPENDED" ? "Loja suspensa por moderação."
      : "Loja fechada por decisão de moderação.";
    return NextResponse.json({ success: true, vendorId: vendor.id, status, verificationLevel: identityLevel, message });
  } catch (error) {
    if (error instanceof Error && error.message === "VENDOR_STATUS_CHANGED") {
      return NextResponse.json({ message: "O estado deste vendedor foi alterado por outra operação. Atualize a lista antes de decidir novamente.", code: "VENDOR_STATUS_CHANGED" }, { status: 409 });
    }
    console.error("[MARKA_VENDOR_REVIEW]", error instanceof Error ? error.message : "unknown error");
    return NextResponse.json({ message: "Não foi possível guardar a decisão." }, { status: 500 });
  }
}
