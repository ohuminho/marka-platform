import { NextResponse } from "next/server";
import { authorizeAdminPermission } from "@/core/authorization/admin-authorization";
import { z } from "zod";
import { prisma } from "@/database/client/prisma";
import { AutomationService } from "@/services/automation/automation.service";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const requireAdmin = () => authorizeAdminPermission("ADMIN_AUTOMATION_RUN");

const inputSchema = z.object({ limit: z.number().int().min(1).max(50).default(20) }).strict();

export async function POST(request: Request) {
  const auth = await requireAdmin();
  if ("error" in auth) return auth.error;
  try {
    const input = inputSchema.parse(await request.json().catch(() => ({})));
    const result = await new AutomationService().processPending(input.limit);
    return NextResponse.json({ ok: true, result }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ message: "Parâmetros inválidos." }, { status: 400 });
    }
    console.error("[MARKA_AUTOMATION_PROCESS]", error instanceof Error ? error.name : "UnknownError");
    return NextResponse.json({ message: "Não foi possível processar os eventos." }, { status: 503 });
  }
}
