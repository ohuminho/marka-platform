import { NextResponse } from "next/server";

import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { settlementFinancialControlsService } from "@/services/settlements/settlement-financial-controls.service";

export const dynamic = "force-dynamic";

export async function GET() {
  const authorization = await authorizeAdminPermission("ADMIN_FINANCE_READ");
  if ("error" in authorization) return authorization.error;

  try {
    const result = await settlementFinancialControlsService.inspect(authorization.organizationId);
    return NextResponse.json(result, {
      headers: { "Cache-Control": "private, no-store, max-age=0" },
    });
  } catch (error) {
    console.error("[ADMIN_FINANCE_CONTROLS]", error);
    return NextResponse.json(
      { message: "Não foi possível consultar os controlos financeiros." },
      { status: 503, headers: { "Cache-Control": "private, no-store, max-age=0" } },
    );
  }
}
