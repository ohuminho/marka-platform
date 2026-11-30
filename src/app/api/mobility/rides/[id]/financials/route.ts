import { NextResponse } from "next/server";

import {
  authenticateMobilityRequest,
  getIdempotencyKey,
  getRequestContext,
} from "@/app/api/mobility/_lib/auth";

import {
  mobilityFinancialOrchestratorService,
} from "@/services/mobility/finance/mobility-financial-orchestrator.service";

import {
  commissionPolicyService,
} from "@/services/finance/commission/commission-policy.service";

import {
  MobilityRideService,
} from "@/services/mobility/rides/mobility-ride.service";

interface RouteContext {
  params: Promise<{
    id: string;
  }>;
}

const mobilityRideService =
  new MobilityRideService();

export async function POST(
  request: Request,
  context: RouteContext,
) {
  const authentication =
    await authenticateMobilityRequest(
      request,
    );

  if (!authentication.ok) {
    return authentication.response;
  }

  const { id: rideId } =
    await context.params;

  if (!rideId?.trim()) {
    return NextResponse.json(
      {
        message:
          "Ride id is required.",
        code:
          "RIDE_ID_REQUIRED",
      },
      { status: 400 },
    );
  }

  let body:
    Record<string, unknown>;

  try {
    const parsed =
      await request.json();

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      return NextResponse.json(
        {
          message:
            "Request body must be an object.",
          code:
            "INVALID_REQUEST_BODY",
        },
        { status: 400 },
      );
    }

    body =
      parsed as Record<
        string,
        unknown
      >;
  } catch {
    return NextResponse.json(
      {
        message:
          "Invalid JSON request body.",
        code:
          "INVALID_JSON_BODY",
      },
      { status: 400 },
    );
  }

  const operation =
    typeof body.operation === "string"
      ? body.operation
          .trim()
          .toUpperCase()
      : "";

  if (
    operation !== "INITIALIZE" &&
    operation !== "FINALIZE"
  ) {
    return NextResponse.json(
      {
        message:
          "Financial operation must be INITIALIZE or FINALIZE.",
        code:
          "INVALID_FINANCIAL_OPERATION",
      },
      { status: 400 },
    );
  }

  const ride =
    await mobilityRideService.getById(
      rideId,
    );

  if (!ride) {
    return NextResponse.json(
      {
        message:
          "Mobility ride not found.",
        code:
          "RIDE_NOT_FOUND",
      },
      { status: 404 },
    );
  }

  if (
    ride.organizationId !==
    authentication.session.organizationId
  ) {
    return NextResponse.json(
      {
        message:
          "Mobility ride organization access denied.",
        code:
          "RIDE_ORGANIZATION_ACCESS_DENIED",
      },
      { status: 403 },
    );
  }

  const requestContext =
    getRequestContext(request);

  if (
    operation ===
    "INITIALIZE"
  ) {
    if (
      ride.riderId !==
      authentication.session.userId
    ) {
      return NextResponse.json(
        {
          message:
            "Only the rider can initialize ride financials.",
          code:
            "RIDER_FINANCIAL_ACCESS_REQUIRED",
        },
        { status: 403 },
      );
    }

    const paymentMethod =
      typeof body.paymentMethod === "string"
        ? body.paymentMethod.trim().toUpperCase()
        : "CASH";

    // Cash is supported by the internal ledger. Digital collection remains
    // closed until a verified payment-provider webhook is connected.
    if (paymentMethod !== "CASH") {
      return NextResponse.json(
        {
          message: "Digital Mobility payment is unavailable until provider confirmation is integrated. Select cash for this ride.",
          code: "MOBILITY_DIGITAL_PAYMENT_NOT_CONFIGURED",
        },
        { status: 409 },
      );
    }

    const idempotencyKey = getIdempotencyKey(request, body);
    if (!idempotencyKey) {
      return NextResponse.json(
        { message: "Idempotency key is required.", code: "IDEMPOTENCY_KEY_REQUIRED" },
        { status: 400 },
      );
    }

    if (ride.status !== "TRIP_IN_PROGRESS") {
      return NextResponse.json(
        {
          message: "Cash payment can only be prepared while the ride is in progress.",
          code: "MOBILITY_PAYMENT_INITIALIZATION_OUT_OF_SEQUENCE",
        },
        { status: 409 },
      );
    }

    const metadata = isRecord(ride.metadata) ? ride.metadata : {};
    const storedPaymentMethod = typeof metadata.paymentMethod === "string"
      ? metadata.paymentMethod.trim().toUpperCase()
      : "CASH";
    if (storedPaymentMethod !== paymentMethod) {
      return NextResponse.json(
        { message: "A forma de pagamento não corresponde à opção registada no pedido da viagem.", code: "MOBILITY_PAYMENT_METHOD_MISMATCH" },
        { status: 409 },
      );
    }
    const pricingSnapshot = isRecord(metadata.pricingSnapshot)
      ? metadata.pricingSnapshot
      : null;
    const estimatedFareValue = metadata.estimatedFareMinor;

    if (
      !pricingSnapshot ||
      pricingSnapshot.source !== "MARKA_SERVER_TARIFF" ||
      pricingSnapshot.version !== 1 ||
      pricingSnapshot.serviceType !== ride.serviceType ||
      pricingSnapshot.currency !== ride.currency ||
      typeof estimatedFareValue !== "string" ||
      !/^[0-9]+$/.test(estimatedFareValue) ||
      pricingSnapshot.totalMinor !== estimatedFareValue
    ) {
      return NextResponse.json(
        {
          message: "The ride does not contain a valid server-generated fare snapshot. Financial initialization is blocked.",
          code: "MOBILITY_SERVER_FARE_SNAPSHOT_MISSING",
        },
        { status: 409 },
      );
    }

    const estimatedFareMinor = BigInt(estimatedFareValue);
    const policy = commissionPolicyService.getMobilityPolicy(ride.serviceType);
    const result = await mobilityFinancialOrchestratorService.initializeRideFinancials({
      organizationId: authentication.session.organizationId,
      rideId,
      riderId: ride.riderId,
      driverId: ride.driver?.id ?? undefined,
      paymentMethod: "CASH",
      currency: ride.currency,
      estimatedFareMinor,
      finalFareMinor: estimatedFareMinor,
      commissionRateBps: policy.rateBps,
      commissionPolicyKey: policy.key,
      commissionPolicyVersion: policy.version,
      pricingSnapshot,
      metadata: {
        source: "MARKA_SERVER_TARIFF",
        pricingVersion: pricingSnapshot.version,
      },
      idempotencyKey,
      actorUserId: authentication.session.userId,
      correlationId: requestContext.correlationId,
      requestId: requestContext.requestId,
      ipAddress: requestContext.ipAddress,
      userAgent: requestContext.userAgent,
    });

    return NextResponse.json(
      { financials: result, pricingSnapshot },
      { status: 200 },
    );
  }

  if (
    !ride.driver ||
    ride.driver.user?.id !==
      authentication.session.userId
  ) {
    return NextResponse.json(
      {
        message:
          "Only the assigned driver can finalize ride financials.",
        code:
          "DRIVER_FINANCIAL_ACCESS_REQUIRED",
      },
      { status: 403 },
    );
  }

  const metadata = isRecord(ride.metadata) ? ride.metadata : {};
  const pricingSnapshot = isRecord(metadata.pricingSnapshot) ? metadata.pricingSnapshot : null;
  const lockedFareValue = metadata.estimatedFareMinor;
  const lockedFareMinor = parseBigInt(lockedFareValue);
  if (
    !pricingSnapshot ||
    pricingSnapshot.source !== "MARKA_SERVER_TARIFF" ||
    pricingSnapshot.version !== 1 ||
    pricingSnapshot.serviceType !== ride.serviceType ||
    pricingSnapshot.currency !== ride.currency ||
    typeof pricingSnapshot.quoteId !== "string" ||
    typeof lockedFareValue !== "string" ||
    pricingSnapshot.totalMinor !== lockedFareValue ||
    lockedFareMinor === null
  ) {
    return NextResponse.json(
      { message: "A viagem não contém uma tarifa final MARKA válida. A liquidação foi bloqueada.", code: "MOBILITY_FINAL_FARE_SNAPSHOT_INVALID" },
      { status: 409 },
    );
  }
  const submittedFinalFare = parseBigInt(body.finalFareMinor);
  if (submittedFinalFare === null || submittedFinalFare !== lockedFareMinor) {
    return NextResponse.json(
      { message: "O valor final não pode ser alterado. Deve corresponder exactamente à tarifa confirmada pelo passageiro.", code: "MOBILITY_FINAL_FARE_IMMUTABLE" },
      { status: 409 },
    );
  }
  const finalFareMinor = lockedFareMinor;

  const paymentIdempotencyKey =
    typeof body.paymentIdempotencyKey ===
    "string"
      ? body.paymentIdempotencyKey.trim()
      : "";

  const settlementIdempotencyKey =
    typeof body.settlementIdempotencyKey ===
    "string"
      ? body.settlementIdempotencyKey.trim()
      : "";

  const settlementCompletionIdempotencyKey =
    typeof body
      .settlementCompletionIdempotencyKey ===
    "string"
      ? body
          .settlementCompletionIdempotencyKey
          .trim()
      : "";

  if (
    !paymentIdempotencyKey ||
    !settlementIdempotencyKey ||
    !settlementCompletionIdempotencyKey
  ) {
    return NextResponse.json(
      {
        message:
          "Payment and settlement idempotency keys are required.",
        code:
          "FINANCIAL_IDEMPOTENCY_KEYS_REQUIRED",
      },
      { status: 400 },
    );
  }

  const availableDigitalProceedsMinor =
    body.availableDigitalProceedsMinor !==
    undefined
      ? parseBigInt(
          body.availableDigitalProceedsMinor,
        )
      : undefined;

  if (
    body.availableDigitalProceedsMinor !==
      undefined &&
    availableDigitalProceedsMinor ===
      null
  ) {
    return NextResponse.json(
      {
        message:
          "availableDigitalProceedsMinor must be a valid non-negative integer.",
        code:
          "INVALID_DIGITAL_PROCEEDS",
      },
      { status: 400 },
    );
  }

  const sourceReference =
    typeof body.sourceReference ===
    "string"
      ? body.sourceReference.trim()
      : undefined;

  const result =
    await mobilityFinancialOrchestratorService
      .finalizeRideFinancials({
        organizationId:
          authentication.session
            .organizationId,

        rideId,

        finalFareMinor,

        availableDigitalProceedsMinor:
          availableDigitalProceedsMinor ??
          undefined,

        sourceReference,

        actorUserId:
          authentication.session.userId,

        correlationId:
          requestContext.correlationId,

        requestId:
          requestContext.requestId,

        ipAddress:
          requestContext.ipAddress,

        userAgent:
          requestContext.userAgent,

        paymentIdempotencyKey,

        settlementIdempotencyKey,

        settlementCompletionIdempotencyKey,

        metadata:
          isRecord(
            body.metadata,
          )
            ? body.metadata
            : undefined,
      });

  return NextResponse.json(
    result,
    { status: 200 },
  );
}

function parseBigInt(
  value: unknown,
): bigint | null {
  if (
    typeof value ===
    "bigint"
  ) {
    return value >= BigInt(0)
      ? value
      : null;
  }

  if (
    typeof value ===
    "number"
  ) {
    if (
      !Number.isSafeInteger(value) ||
      value < 0
    ) {
      return null;
    }

    return BigInt(value);
  }

  if (
    typeof value ===
      "string"
  ) {
    const normalized =
      value.trim();

    if (
      !/^[0-9]+$/.test(
        normalized,
      )
    ) {
      return null;
    }

    try {
      return BigInt(
        normalized,
      );
    } catch {
      return null;
    }
  }

  return null;
}

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value)
  );
}

