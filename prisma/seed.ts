import {
  PrismaClient,
  OrganizationType,
  RoleStatus,
} from "@prisma/client";

const prisma = new PrismaClient();

const permissions = [
  "USER_READ",
  "USER_UPDATE",

  "VENDOR_CREATE",
  "VENDOR_UPDATE",

  "PRODUCT_CREATE",
  "PRODUCT_UPDATE",
  "PRODUCT_DELETE",

  "ORDER_CREATE",
  "ORDER_MANAGE",

  "PAYMENT_PROCESS",

  "SETTLEMENT_PAYOUT_EXECUTE",
  "SETTLEMENT_RECONCILIATION_EXECUTE",
  "SETTLEMENT_RECONCILIATION_RESOLVE",

  "ADMIN_ACCESS",
  "ADMIN_USERS_READ",
  "ADMIN_USERS_MANAGE",
  "ADMIN_VENDORS_READ",
  "ADMIN_VENDORS_REVIEW",
  "ADMIN_STORE_CLAIMS_REVIEW",
  "ADMIN_MOBILITY_READ",
  "ADMIN_MOBILITY_REVIEW",
  "ADMIN_FREIGHT_READ",
  "ADMIN_FREIGHT_MANAGE",
  "ADMIN_ADS_READ",
  "ADMIN_ADS_MANAGE",
  "ADMIN_GROWTH_READ",
  "ADMIN_REPORTS_READ",
  "ADMIN_LEADS_READ",
  "ADMIN_LEADS_MANAGE",
  "ADMIN_TRUST_READ",
  "ADMIN_TRUST_MANAGE",
  "ADMIN_PRIVATE_PROFESSIONALS_REVIEW",
  "ADMIN_AUTOMATION_RUN",
  "ADMIN_COMPLIANCE_READ",
  "ADMIN_COMPLIANCE_MANAGE",
  "ADMIN_FINANCE_READ",
  "ADMIN_SUPPORT_READ",
  "ADMIN_SUPPORT_MANAGE",
];

const roles = [
  {
    name: "CUSTOMER",
    description: "Standard MARKA customer",
  },
  {
    name: "VENDOR",
    description: "MARKA vendor operator",
  },
  {
    name: "DRIVER",
    description: "MARKA Mobility driver partner pending operational approval",
  },
  {
    name: "ADMIN",
    description: "MARKA platform administrator",
  },
  {
    name: "SUPER_ADMIN",
    description: "MARKA platform super administrator",
  },
  {
    name: "SUPPORT_OPERATOR",
    description: "Limited customer support and compliance operations",
  },
  {
    name: "MARKETPLACE_OPERATOR",
    description: "Marketplace moderation and merchant operations",
  },
  {
    name: "MOBILITY_OPERATOR",
    description: "Mobility and freight operational management",
  },
  {
    name: "TRUST_OPERATOR",
    description: "Trust, safety and account moderation",
  },
  {
    name: "ANALYST_READONLY",
    description: "Read-only growth and platform reporting",
  },
  {
    name: "FINANCE_AUDITOR_READONLY",
    description: "Read-only settlement and financial control oversight",
  },
  {
    name: "COMPLIANCE_REVIEWER",
    description: "Identity and business compliance review",
  },
];

async function main() {
  const tenant =
    await prisma.tenant.upsert({
      where: {
        key: "marka",
      },
      update: {
        name: "MARKA Platform",
      },
      create: {
        key: "marka",
        name: "MARKA Platform",
      },
    });

  const marketplaceCategories = [
    "Eletrónica", "Moda e acessórios", "Casa e jardim", "Alimentação e mercearia",
    "Beleza e cuidados", "Desporto e lazer", "Livros e media", "Automóveis",
    "Motociclos", "Imóveis e arrendamento", "Indústria e produção",
    "Agricultura e agropecuária", "Materiais de construção e ferragens",
    "Iluminação e material elétrico", "Portas, janelas e carpintaria", "Calçado",
    "Mobiliário e decoração", "Equipamentos e máquinas", "Embalagens e consumíveis",
    "Água e bebidas", "Produtos por atacado", "Serviços: Eventos e festas",
    "Serviços: Música e entretenimento", "Serviços: Catering e cozinha",
    "Serviços: Decoração, som e iluminação", "Serviços: Fotografia e vídeo",
    "Serviços: Casa e manutenção", "Serviços: Beleza e bem-estar",
    "Serviços: Limpeza e apoio", "Serviços: Educação e formação",
    "Serviços: Tecnologia e profissionais", "Serviços: Outros", "Seguros e proteção",
    "Eventos e bilhética", "Energia solar e soluções energéticas", "Carreira e currículos", "Lojas de bairro", "Outros",
    "Materiais de construção: Areia",
    "Materiais de construção: Burgau e burgalho",
    "Materiais de construção: Brita e agregados",
    "Materiais de construção: Cimento, cal e argamassas",
    "Materiais de construção: Blocos e pavês",
    "Materiais de construção: Tijolos",
    "Materiais de construção: Telhas e coberturas",
    "Materiais de construção: Chapas de zinco e perfis",
    "Materiais de construção: Ferro, aço e varões",
    "Materiais de construção: Tintas e impermeabilização",
    "Materiais de construção: Tubos e canalização",
    "Materiais de construção: Cerâmica e sanitários",
    "Materiais de construção: Vidros e caixilharia",
    "Metalurgia e transformação de metais",
    "Metalurgia: Serralharia e estruturas metálicas",
    "Metalurgia: Alumínio e inox",
    "Metalurgia: Chapas, perfis e tubos metálicos",
    "Serviços: Construção civil e empreitadas",
    "Serviços: Pedreiros e alvenaria",
    "Serviços: Telhados e coberturas",
    "Serviços: Pintura e acabamentos",
    "Eletrónica: Telemóveis e acessórios",
    "Eletrónica: Computadores e informática",
    "Eletrónica: Televisores, áudio e vídeo",
    "Eletrónica: Eletrodomésticos",
    "Eletrónica: Componentes e acessórios",
    "Equipamentos: Máquinas de construção",
    "Equipamentos: Ferramentas profissionais",
    "Indústria: Matérias-primas e consumíveis",
    "Indústria: Peças e manutenção industrial",
  ];

  for (const name of marketplaceCategories) {
    const existing = await prisma.category.findFirst({
      where: { name: { equals: name, mode: "insensitive" }, status: "ACTIVE" },
      select: { id: true },
    });
    if (!existing) {
      await prisma.category.create({ data: { name, status: "ACTIVE" } });
    }
  }

  const organization =
    await prisma.organization.upsert({
      where: {
        slug: "marka-platform",
      },
      update: {
        name: "MARKA Platform",
        tenantId: tenant.id,
        type: OrganizationType.PLATFORM,
      },
      create: {
        tenantId: tenant.id,
        name: "MARKA Platform",
        slug: "marka-platform",
        type: OrganizationType.PLATFORM,
      },
    });

  const permissionRecords =
    new Map<
      string,
      { id: string }
    >();

  for (const action of permissions) {
    const permission =
      await prisma.permission.upsert({
        where: {
          action,
        },
        update: {},
        create: {
          action,
        },
        select: {
          id: true,
        },
      });

    permissionRecords.set(
      action,
      permission
    );
  }

  for (const roleDefinition of roles) {
    const role =
      await prisma.role.upsert({
        where: {
          organizationId_name: {
            organizationId:
              organization.id,
            name:
              roleDefinition.name,
          },
        },
        update: {
          description:
            roleDefinition.description,
          status:
            RoleStatus.ACTIVE,
        },
        create: {
          organizationId:
            organization.id,
          name:
            roleDefinition.name,
          description:
            roleDefinition.description,
          status:
            RoleStatus.ACTIVE,
        },
        select: {
          id: true,
        },
      });

    const rolePermissions =
      roleDefinition.name === "CUSTOMER"
        ? ["USER_READ", "ORDER_CREATE"]
        : roleDefinition.name === "VENDOR"
          ? [
              "USER_READ",
              "USER_UPDATE",
              "VENDOR_CREATE",
              "VENDOR_UPDATE",
              "PRODUCT_CREATE",
              "PRODUCT_UPDATE",
              "PRODUCT_DELETE",
              "ORDER_MANAGE",
            ]
          : roleDefinition.name === "ADMIN"
            ? permissions.filter((permission) =>
                !permission.startsWith("ADMIN_")
              )
            : roleDefinition.name === "SUPPORT_OPERATOR"
              ? [
                  "ADMIN_SUPPORT_READ",
                  "ADMIN_SUPPORT_MANAGE",
                ]
              : roleDefinition.name === "MARKETPLACE_OPERATOR"
                ? [
                    "ADMIN_VENDORS_READ",
                    "ADMIN_VENDORS_REVIEW",
                    "ADMIN_STORE_CLAIMS_REVIEW",
                    "ADMIN_ADS_READ",
                    "ADMIN_ADS_MANAGE",
                    "ADMIN_PRIVATE_PROFESSIONALS_REVIEW",
                  ]
                : roleDefinition.name === "MOBILITY_OPERATOR"
                  ? [
                      "ADMIN_MOBILITY_READ",
                      "ADMIN_MOBILITY_REVIEW",
                      "ADMIN_FREIGHT_READ",
                      "ADMIN_FREIGHT_MANAGE",
                    ]
                  : roleDefinition.name === "TRUST_OPERATOR"
                    ? [
                        "ADMIN_USERS_READ",
                        "ADMIN_TRUST_READ",
                        "ADMIN_TRUST_MANAGE",
                      ]
                    : roleDefinition.name === "ANALYST_READONLY"
                      ? ["ADMIN_GROWTH_READ", "ADMIN_REPORTS_READ"]
                      : roleDefinition.name === "FINANCE_AUDITOR_READONLY"
                        ? ["ADMIN_FINANCE_READ"]
                        : roleDefinition.name === "COMPLIANCE_REVIEWER"
                          ? ["ADMIN_COMPLIANCE_READ", "ADMIN_COMPLIANCE_MANAGE"]
                          : permissions;

    if (roleDefinition.name === "ADMIN") {
      await prisma.rolePermission.deleteMany({
        where: {
          roleId: role.id,
          permission: {
            action: {
              in: [
                "PAYMENT_PROCESS",
                "WALLET_MANAGE",
                "SETTLEMENT_PAYOUT_EXECUTE",
                "SETTLEMENT_RECONCILIATION_EXECUTE",
                "SETTLEMENT_RECONCILIATION_RESOLVE",
              ],
            },
          },
        },
      });
    }

    for (const action of rolePermissions) {
      const permission =
        permissionRecords.get(
          action
        );

      if (!permission) {
        continue;
      }

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId:
              permission.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId:
            permission.id,
        },
      });
    }
  }

  console.log(
    `MARKA foundation seed completed for organization ${organization.name}.`
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
