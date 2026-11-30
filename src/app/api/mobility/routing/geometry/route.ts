import { createHash, randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { AuthConfig } from "@/core/authentication/auth.config";
import { reserveApiRequests } from "@/core/security/api-rate-limit";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";
import { quoteMobilityFare } from "@/services/mobility/pricing/mobility-tariff.service";
import {
  MobilityRoutingError,
  mobilityRoutingService,
} from "@/services/mobility/pricing/mobility-routing.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 10;

const mobilityServiceTypeSchema = z.enum(["TAXI","EXECUTIVE","MOTO_TAXI","VAN","MINIBUS","BUS","COACH","PICKUP","LIGHT_TRUCK","MEDIUM_TRUCK","TIPPER_TRUCK","HEAVY_TRUCK"]);

const coordinatesSchema = z.object({
  originLat: z.coerce.number().finite().min(-90).max(90),
  originLng: z.coerce.number().finite().min(-180).max(180),
  destinationLat: z.coerce.number().finite().min(-90).max(90),
  destinationLng: z.coerce.number().finite().min(-180).max(180),
  serviceType: mobilityServiceTypeSchema.optional(),
  serviceTypes: z.string().max(256).optional(),
}).strict();

export async function GET(request: Request) {
  try {
    const token = (await cookies()).get(AuthConfig.cookies.name)?.value;
    if (!token) {
      return NextResponse.json(
        { message: "Authentication required.", code: "AUTHENTICATION_REQUIRED" },
        { status: 401 },
      );
    }

    const session = await new SessionService().validate(token);
    if (!session) {
      return NextResponse.json(
        { message: "Invalid or expired session.", code: "INVALID_SESSION" },
        { status: 401 },
      );
    }

    const parsed = coordinatesSchema.safeParse(
      Object.fromEntries(new URL(request.url).searchParams.entries()),
    );
    if (!parsed.success) {
      return NextResponse.json(
        { message: "Route coordinates are invalid.", code: "MOBILITY_COORDINATES_INVALID" },
        { status: 400 },
      );
    }

    const organizationId = session.organizationId;
    if (!organizationId) return NextResponse.json({ message: "Selecione uma organização activa para obter uma cotação.", code: "MOBILITY_ORGANIZATION_REQUIRED" }, { status: 403 });

    const privileged = session.isFounder || ["ADMIN", "SUPER_ADMIN", "SYSTEM_ADMIN"].includes(session.role);
    const [quota, globalQuota] = await reserveApiRequests([
      {
        scope: "MOBILITY_ROUTE_GEOMETRY",
        actorUserId: session.userId,
        bypass: privileged,
        windows: [
          { limit: 10, windowMs: 60_000 },
          { limit: 100, windowMs: 24 * 60 * 60 * 1000 },
        ],
      },
      {
        scope: "MOBILITY_ROUTE_GEOMETRY_GLOBAL",
        anonymousIdentity: "marka:shared-osrm-geometry-provider",
        windows: [
          { limit: 60, windowMs: 60_000 },
          { limit: 2_000, windowMs: 24 * 60 * 60 * 1000 },
        ],
      },
    ]);
    if (!quota.allowed) {
      return NextResponse.json(
        { message: "Route request limit reached.", code: "RATE_LIMITED" },
        {
          status: 429,
          headers: {
            "Retry-After": String(quota.retryAfterSeconds),
            "Cache-Control": "private, no-store, max-age=0",
          },
        },
      );
    }
    if (!globalQuota.allowed) {
      return NextResponse.json(
        { message: "O serviço de rotas está temporariamente ocupado. Tenta novamente dentro de instantes.", code: "ROUTING_PROVIDER_CAPACITY" },
        {
          status: 429,
          headers: {
            "Retry-After": String(globalQuota.retryAfterSeconds),
            "Cache-Control": "private, no-store, max-age=0",
          },
        },
      );
    }

    const requestedServiceTypes = parsed.data.serviceTypes
      ? parsed.data.serviceTypes.split(",").map((value) => value.trim()).filter(Boolean)
      : parsed.data.serviceType
        ? [parsed.data.serviceType]
        : [];
    const validatedServiceTypes = z.array(mobilityServiceTypeSchema).max(12).safeParse([...new Set(requestedServiceTypes)]);
    if (!validatedServiceTypes.success) {
      return NextResponse.json(
        { message: "One or more Mobility service types are invalid.", code: "MOBILITY_SERVICE_TYPE_INVALID" },
        { status: 400 },
      );
    }

    const route = await mobilityRoutingService.getGeometry(
      {
        latitude: parsed.data.originLat,
        longitude: parsed.data.originLng,
      },
      {
        latitude: parsed.data.destinationLat,
        longitude: parsed.data.destinationLng,
      },
    );

    const fareEntries = await Promise.all(validatedServiceTypes.data.map(async (type) => {
      const calculated = quoteMobilityFare(type, route.distanceMeters, route.durationSeconds);
      if (!calculated) return [type, null] as const;
      const quoteId = "mobility-fare-quote:" + randomUUID();
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);
      const snapshot = {
        quoteId, organizationId, riderId: session.userId, serviceType: type,
        currency: calculated.currency, totalMinor: calculated.totalMinor, totalAOA: calculated.totalAOA,
        distanceMeters: calculated.distanceMeters, durationSeconds: calculated.durationSeconds,
        origin: { latitude: parsed.data.originLat, longitude: parsed.data.originLng },
        destination: { latitude: parsed.data.destinationLat, longitude: parsed.data.destinationLng },
        policyVersion: 1,
      };
      const scope = `mobility:fare:quote:${organizationId}:${session.userId}`;
      const requestHash = createHash("sha256").update(JSON.stringify(snapshot)).digest("hex");
      await prisma.idempotencyRecord.create({
        data: {
          key: quoteId, scope, userId: session.userId, requestHash,
          status: "COMPLETED", responseStatus: 200, responseBody: snapshot,
          resourceType: "MOBILITY_FARE_QUOTE", expiresAt,
        },
      });
      return [type, { ...calculated, quoteId, expiresAt: expiresAt.toISOString() }] as const;
    }));
    const fares = Object.fromEntries(fareEntries);
    const fare = parsed.data.serviceType ? fares[parsed.data.serviceType] ?? null : null;

    return NextResponse.json(
      {
        route,
        fare,
        fares,
        fareStatus: fare ? "AVAILABLE" : "TARIFF_NOT_CONFIGURED",
      },
      { headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  } catch (error) {
    const code =
      error instanceof MobilityRoutingError
        ? error.code
        : "MOBILITY_ROUTING_PROVIDER_UNAVAILABLE";
    console.error("[mobility-routing] geometry request failed", {
      requestId: request.headers.get("x-vercel-id") ?? undefined,
      code,
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    const status =
      code === "MOBILITY_COORDINATES_INVALID"
        ? 400
        : code === "MOBILITY_ROUTE_NOT_FOUND"
          ? 422
          : 503;
    return NextResponse.json(
      {
        message: error instanceof MobilityRoutingError
          ? error.message
          : "O serviço de rotas da MARKA está temporariamente indisponível. Tente novamente.",
        code,
      },
      { status, headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  }
}
