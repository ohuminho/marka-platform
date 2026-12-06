import { headers } from "next/headers";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/database/client/prisma";

export const dynamic = "force-dynamic";

const DRIVER_DOCUMENTS = ["IDENTITY_DOCUMENT", "DRIVING_LICENSE", "CRIMINAL_RECORD"];
const MOTORCYCLE_DRIVER_DOCUMENTS = ["MOTOTAXI_PROFESSIONAL_CARD"];
const VEHICLE_DOCUMENTS = ["VEHICLE_REGISTRATION", "VEHICLE_OWNERSHIP", "VEHICLE_INSURANCE", "VEHICLE_INSPECTION", "VEHICLE_SERVICE_LICENSE"];
const decisionSchema = z.object({
  driverId: z.string().uuid(),
  status: z.enum(["ACTIVE", "SUSPENDED", "BLOCKED", "INACTIVE"]),
  reason: z.string().trim().max(2000).optional(),
});

const authorizeAdmin = (permission: Parameters<typeof authorizeAdminPermission>[0]) => authorizeAdminPermission(permission, { scope: "selected-organization" });

function isCurrentVerified(items: Array<{ documentType: string; status: string; documentExpiry: Date | null; reviewedBy: string | null }>, type: string, now: Date, driverUserId: string) {
  return items.some((item) =>
    item.documentType === type &&
    item.status === "VERIFIED" &&
    item.reviewedBy !== driverUserId &&
    (!item.documentExpiry || item.documentExpiry > now)
  );
}

export async function GET() {
  const auth = await authorizeAdmin("ADMIN_MOBILITY_READ");
  if ("error" in auth) return auth.error;
  const drivers = await prisma.mobilityDriver.findMany({
    where: { organizationId: auth.organizationId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      organization: { select: { id: true, name: true, slug: true } },
      verifications: { select: { id: true, documentType: true, status: true, documentExpiry: true, rejectionReason: true, reviewedBy: true } },
      vehicles: { where: { activeUntil: null, isPrimary: true }, include: { vehicle: { include: { verifications: { select: { id: true, documentType: true, status: true, documentExpiry: true, rejectionReason: true, reviewedBy: true } } } } } },
    },
    orderBy: { updatedAt: "desc" },
    take: 200,
  });
  return NextResponse.json({
    drivers: drivers.map((driver) => ({
      id: driver.id, status: driver.status, displayName: driver.displayName, licenseNumber: driver.licenseNumber,
      createdAt: driver.createdAt.toISOString(), user: driver.user, organization: driver.organization,
      verifications: driver.verifications.map((item) => ({ ...item, documentExpiry: item.documentExpiry?.toISOString() ?? null })),
      vehicle: (driver.vehicles[0]?.vehicle ? {
        ...driver.vehicles[0].vehicle,
        createdAt: driver.vehicles[0].vehicle.createdAt.toISOString(),
        updatedAt: driver.vehicles[0].vehicle.updatedAt.toISOString(),
        verifications: driver.vehicles[0].vehicle.verifications.map((item) => ({ ...item, documentExpiry: item.documentExpiry?.toISOString() ?? null })),
      } : null),
    })),
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export async function PATCH(request: Request) {
  const auth = await authorizeAdmin("ADMIN_MOBILITY_REVIEW");
  if ("error" in auth) return auth.error;
  const parsed = decisionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ message: "Decisão de revisão inválida.", errors: parsed.error.flatten().fieldErrors }, { status: 400 });
  const { driverId, status, reason } = parsed.data;
  const requiresReason = status === "SUSPENDED" || status === "BLOCKED";
  if (requiresReason && (reason?.trim().length ?? 0) < 8) {
    return NextResponse.json({ message: "Indique um motivo com pelo menos 8 caracteres.", code: "DRIVER_REASON_REQUIRED" }, { status: 422 });
  }

  const requestHeaders = await headers();
  const ipAddress = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ?? null;
  const userAgent = requestHeaders.get("user-agent")?.slice(0, 500) ?? null;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string }>>`
        SELECT "id" FROM "MobilityDriver"
        WHERE "id" = ${driverId} AND "organizationId" = ${auth.organizationId}
        FOR UPDATE
      `;
      if (locked.length !== 1) throw new Error("DRIVER_NOT_FOUND");

      const driver = await tx.mobilityDriver.findFirst({
        where: { id: driverId, organizationId: auth.organizationId },
        include: {
          verifications: { select: { documentType: true, status: true, documentExpiry: true, reviewedBy: true } },
          vehicles: { where: { activeUntil: null, isPrimary: true }, include: { vehicle: { include: { verifications: { select: { documentType: true, status: true, documentExpiry: true, reviewedBy: true } } } } } },
        },
      });
      if (!driver) throw new Error("DRIVER_NOT_FOUND");

      const primaryVehicle = driver.vehicles[0]?.vehicle ?? null;
      if (status === "ACTIVE") {
        const now = new Date();
        const driverRequirements = primaryVehicle?.type === "MOTORCYCLE"
          ? [...DRIVER_DOCUMENTS, ...MOTORCYCLE_DRIVER_DOCUMENTS]
          : DRIVER_DOCUMENTS;
        const missingDriverDocuments = driverRequirements.filter((type) => !isCurrentVerified(driver.verifications, type, now, driver.userId));
        const vehicleRequirements = primaryVehicle?.type === "MOTORCYCLE"
          ? [...VEHICLE_DOCUMENTS, "VEHICLE_IDENTIFICATION_MARKINGS"]
          : VEHICLE_DOCUMENTS;
        const missingVehicleDocuments = primaryVehicle
          ? vehicleRequirements.filter((type) => !isCurrentVerified(primaryVehicle.verifications, type, now, driver.userId))
          : ["VEHICLE_NOT_REGISTERED"];
        if (missingDriverDocuments.length || missingVehicleDocuments.length || !primaryVehicle) {
          throw new Error("DRIVER_COMPLIANCE_INCOMPLETE:" + JSON.stringify({ missingDriverDocuments, missingVehicleDocuments }));
        }
      }

      const updated = await tx.mobilityDriver.updateMany({
        where: { id: driver.id, organizationId: auth.organizationId, status: driver.status },
        data: { status },
      });
      if (updated.count !== 1) throw new Error("DRIVER_STATUS_CHANGED");

      if (status === "ACTIVE" && primaryVehicle) {
        const vehicleUpdated = await tx.mobilityVehicle.updateMany({
          where: { id: primaryVehicle.id, status: primaryVehicle.status },
          data: { status: "ACTIVE" },
        });
        if (vehicleUpdated.count !== 1) throw new Error("DRIVER_VEHICLE_CHANGED");
      } else if (status !== "ACTIVE") {
        await tx.mobilityDriverAvailability.updateMany({
          where: { driverId: driver.id },
          data: { status: "OFFLINE", lastOfflineAt: new Date() },
        });
      }

      await tx.auditLog.create({
        data: {
          actorUserId: auth.user.id,
          actorType: "ADMIN",
          organizationId: driver.organizationId,
          action: status === "ACTIVE" ? "MOBILITY_DRIVER_ACTIVATED" : "MOBILITY_DRIVER_STATUS_CHANGED",
          entityType: "MobilityDriver",
          entityId: driver.id,
          ipAddress,
          userAgent,
          metadata: { previousStatus: driver.status, status, reason: reason?.trim() || null, driverUserId: driver.userId, primaryVehicleId: primaryVehicle?.id ?? null },
        },
      });
      return { driverId: driver.id, status, primaryVehicleId: primaryVehicle?.id ?? null };
    });
    return NextResponse.json({ success: true, ...result, message: status === "ACTIVE" ? "Motorista e viatura ativados após verificação." : "Estado operacional atualizado." });
  } catch (error) {
    const code = error instanceof Error ? error.message : "DRIVER_REVIEW_FAILED";
    if (code === "DRIVER_NOT_FOUND") return NextResponse.json({ message: "Candidatura de motorista não encontrada." }, { status: 404 });
    if (code === "DRIVER_STATUS_CHANGED" || code === "DRIVER_VEHICLE_CHANGED") {
      return NextResponse.json({ message: "A candidatura ou a viatura foi alterada por outra operação. Atualize a lista e tente novamente.", code }, { status: 409 });
    }
    if (code.startsWith("DRIVER_COMPLIANCE_INCOMPLETE:")) {
      const details = JSON.parse(code.slice("DRIVER_COMPLIANCE_INCOMPLETE:".length)) as { missingDriverDocuments: string[]; missingVehicleDocuments: string[] };
      return NextResponse.json({
        message: "Ativação bloqueada: todos os documentos obrigatórios têm de estar verificados e dentro da validade, e deve existir uma viatura registada.",
        code: "DRIVER_COMPLIANCE_INCOMPLETE",
        ...details,
      }, { status: 422 });
    }
    console.error("[MARKA_ADMIN_DRIVER_REVIEW]", code);
    return NextResponse.json({ message: "Não foi possível guardar a decisão de revisão." }, { status: 500 });
  }
}
