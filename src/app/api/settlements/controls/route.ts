import { NextResponse } from "next/server";

import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import {
  settlementFinancialControlsService,
} from "@/services/settlements/settlement-financial-controls.service";

export async function GET(
  request: Request
) {
  try {
    const url =
      new URL(
        request.url
      );

    const organizationId =
      url.searchParams
        .get("organizationId")
        ?.trim() ?? "";

    if (!organizationId) {
      return NextResponse.json(
        {
          message:
            "Organization id is required.",
          code:
            "ORGANIZATION_ID_REQUIRED",
        },
        {
          status: 400,
        }
      );
    }

    const authorization = await authorizeAdminPermission(
      "ADMIN_FINANCE_READ",
      { scope: "selected-organization", organizationId },
    );
    if ("error" in authorization) return authorization.error;

    const result =
      await settlementFinancialControlsService.inspect(
        organizationId
      );

    return NextResponse.json(
      result,
      {
        status: 200,
      }
    );
  } catch (error) {
    console.error(
      "[SETTLEMENT_FINANCIAL_CONTROLS_API_ERROR]",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Settlement financial controls inspection failed.";

    if (
      message ===
      "Organization ID is required."
    ) {
      return NextResponse.json(
        {
          message,
          code:
            "ORGANIZATION_ID_REQUIRED",
        },
        {
          status: 400,
        }
      );
    }

    return NextResponse.json(
      {
        message:
          "Settlement financial controls inspection failed.",
        code:
          "SETTLEMENT_FINANCIAL_CONTROLS_FAILED",
      },
      {
        status: 500,
      }
    );
  }
}
