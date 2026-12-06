import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";

import { AuthConfig } from "@/core/authentication/auth.config";
import { SessionService } from "@/core/auth/sessions/session.service";
import { prisma } from "@/database/client/prisma";
import { resolveDriverOrganizationId } from "@/app/api/mobility/_lib/driver-organization";

export const dynamic = "force-dynamic";

const onboardingSchema = z.object({
  displayName: z.string().trim().min(2).max(120).optional(),
  licenseNumber: z.string().trim().min(3).max(80).optional(),
  countryCode: z.string().trim().regex(/^[A-Za-z]{2}$/).default("AO"),
});

const DRIVER_TERMS_VERSION = "MARKA-MOBILITY-DRIVER-2026-10-29";

const REQUIRED_DRIVER_DOCUMENTS = [
  {
    documentType: "IDENTITY_DOCUMENT",
    label: "BI, passaporte ou autorização de residência válida",
  },
  {
    documentType: "DRIVING_LICENSE",
    label: "Carta ou licença de condução válida e adequada à categoria/cilindrada; para moto-táxi, habilitação e carteira profissional legalmente exigidas",
  },
  {
    documentType: "CRIMINAL_RECORD",
    label: "Registo criminal, sujeito às regras oficiais aplicáveis",
  },
] as const;

const MOTOTAXI_DRIVER_DOCUMENT = {
  documentType: "MOTOTAXI_PROFESSIONAL_CARD",
  label: "Carteira profissional de moto-taxista emitida pela entidade competente (obrigatória para moto-táxi)",
  expiryRequired: true,
} as const;

export async function GET(request: Request) {
  const cookieStore = await cookies();
  const sessionToken = cookieStore.get(AuthConfig.cookies.name)?.value;
  if (!sessionToken) {
    return NextResponse.json({ message: "Autenticação necessária.", code: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  }

  const session = await new SessionService().validate(sessionToken);
  if (!session) {
    return NextResponse.json({ message: "Sessão inválida ou expirada.", code: "INVALID_SESSION" }, { status: 401 });
  }

  const organizationId = await resolveDriverOrganizationId(session.userId, request.headers.get("X-Organization-Id")?.trim());
  if (!organizationId) {
    return NextResponse.json({ message: "A conta ainda não tem uma associação MARKA ativa.", code: "MARKA_MEMBERSHIP_REQUIRED" }, { status: 403 });
  }

  const driver = await prisma.mobilityDriver.findFirst({
    where: { userId: session.userId, organizationId },
    include: { verifications: { orderBy: { createdAt: "desc" } }, vehicles: { include: { vehicle: { include: { verifications: true } } } } },
  });

  const primaryVehicle = driver?.vehicles.find((assignment) => assignment.isPrimary && assignment.activeUntil === null)?.vehicle;
  const requiredDriverDocuments = primaryVehicle?.type === "MOTORCYCLE"
    ? [...REQUIRED_DRIVER_DOCUMENTS, MOTOTAXI_DRIVER_DOCUMENT]
    : REQUIRED_DRIVER_DOCUMENTS;

  return NextResponse.json({
    driver,
    requiredDriverDocuments,
    requiredVehicleDocuments: [
      "LIVRETE OU TÍTULO DE PROPRIEDADE",
      "AUTORIZAÇÃO/DECLARAÇÃO DE USO SE O VEÍCULO PERTENCER A TERCEIRO",
      "SEGURO AUTOMÓVEL OBRIGATÓRIO E COBERTURA APLICÁVEL AO SERVIÇO",
      "INSPEÇÃO TÉCNICA E LICENÇA DO VEÍCULO, CONFORME A CATEGORIA",
    ],
    activationPolicy: "O perfil permanece pendente até à verificação dos requisitos, documentos, veículo e enquadramento legal local. Candidaturas fora de AO exigem validação das regras e dos termos aplicáveis à jurisdição antes da ativação. O registo não autoriza automaticamente o início de viagens.",
  }, { headers: { "Cache-Control": "private, no-store, max-age=0" } });
}

export async function POST(request: Request) {
  const cookieStore = await cookies();
  const token = cookieStore.get(AuthConfig.cookies.name)?.value;
  if (!token) {
    return NextResponse.json({ message: "Autenticação necessária.", code: "AUTHENTICATION_REQUIRED" }, { status: 401 });
  }

  const session = await new SessionService().validate(token);
  if (!session) {
    return NextResponse.json({ message: "Sessão inválida ou expirada.", code: "INVALID_SESSION" }, { status: 401 });
  }

  const requestedOrganizationId = request.headers.get("X-Organization-Id")?.trim();

  let input: z.infer<typeof onboardingSchema>;
  try {
    input = onboardingSchema.parse(await request.json());
  } catch {
    return NextResponse.json({ message: "Dados de candidatura inválidos.", code: "INVALID_ONBOARDING_DATA" }, { status: 400 });
  }

  if (input.countryCode.toUpperCase() !== "AO") {
    return NextResponse.json({ message: "A candidatura para este país ainda não está aberta: faltam termos, documentos e validações legais locais aprovados.", code: "MOBILITY_MARKET_NOT_CONFIGURED" }, { status: 409 });
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { id: true, name: true, status: true, emailVerifiedAt: true, phoneVerifiedAt: true },
    });
    if (!user || user.status !== "ACTIVE") {
      return NextResponse.json({ message: "A conta MARKA deve estar ativa.", code: "USER_NOT_ACTIVE" }, { status: 403 });
    }

    const organizationId = await resolveDriverOrganizationId(user.id, requestedOrganizationId);
    if (!organizationId) {
      return NextResponse.json({ message: "A conta ainda não tem uma associação MARKA ativa.", code: "MARKA_MEMBERSHIP_REQUIRED" }, { status: 403 });
    }

    const termsAcceptance = await prisma.auditLog.findFirst({
      where: {
        actorUserId: user.id,
        organizationId,
        action: "MOBILITY_DRIVER_TERMS_ACCEPTED",
        entityType: "MobilityDriverTerms",
        entityId: DRIVER_TERMS_VERSION,
      },
      select: { id: true },
    });
    if (!termsAcceptance) {
      return NextResponse.json(
        { message: "Lê e aceita os Termos de Adesão do Motorista antes de enviar a candidatura.", code: "DRIVER_TERMS_NOT_ACCEPTED" },
        { status: 422 },
      );
    }

    const existing = await prisma.mobilityDriver.findUnique({
      where: { userId: user.id },
      select: { id: true, organizationId: true, status: true, displayName: true },
    });
    if (existing && existing.organizationId !== organizationId) {
      return NextResponse.json(
        { message: "Já existe um perfil de motorista associado a esta conta noutra organização.", code: "DRIVER_PROFILE_ALREADY_LINKED" },
        { status: 409 },
      );
    }
    if (existing) {
      return NextResponse.json({ driver: existing, alreadyApplied: true }, { status: 200 });
    }

    const driver = await prisma.$transaction(async (tx) => {
      const created = await tx.mobilityDriver.create({
        data: {
          organizationId,
          userId: user.id,
          displayName: input.displayName?.trim() || user.name,
          licenseNumber: input.licenseNumber?.trim() || undefined,
          countryCode: input.countryCode.toUpperCase(),
          status: "PENDING",
          metadata: {
            onboardingVersion: 1,
            countryCode: input.countryCode.toUpperCase(),
            jurisdictionReviewRequired: input.countryCode.toUpperCase() !== "AO",
            submittedAt: new Date().toISOString(),
            accountIdentityReused: true,
            emailVerifiedAtSignup: user.emailVerifiedAt?.toISOString() ?? null,
            phoneVerifiedAtSignup: user.phoneVerifiedAt?.toISOString() ?? null,
          },
        },
        select: { id: true, status: true, displayName: true, createdAt: true },
      });

      await tx.mobilityDriverVerification.createMany({
        data: REQUIRED_DRIVER_DOCUMENTS.map((document) => ({
          driverId: created.id,
          documentType: document.documentType,
          status: "PENDING" as const,
          metadata: {
            requirementLabel: document.label,
            source: input.countryCode.toUpperCase() === "AO" ? "AO_DRIVER_ONBOARDING_CHECKLIST" : "INTERNATIONAL_DRIVER_ONBOARDING_CHECKLIST",
            documentSubmitted: false,
          },
        })),
      });

      return created;
    });

    return NextResponse.json({
      driver,
      requiredDriverDocuments: REQUIRED_DRIVER_DOCUMENTS,
      nextStep: input.countryCode.toUpperCase() === "AO" ? "Submeter os documentos exigidos e registar o veículo. O perfil não pode ficar online até à verificação e ativação." : "Candidatura internacional registada. Antes da ativação, a MARKA terá de validar os documentos, licenças, seguros, termos e regras locais deste país.",
    }, { status: 201, headers: { "Cache-Control": "private, no-store, max-age=0" } });
  } catch (error) {
    console.error("[MARKA_DRIVER_ONBOARDING_ERROR]", error);
    return NextResponse.json({ message: "Não foi possível iniciar a candidatura de motorista.", code: "DRIVER_ONBOARDING_FAILED" }, { status: 500 });
  }
}
