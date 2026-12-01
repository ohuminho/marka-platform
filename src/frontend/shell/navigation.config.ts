import type {
  PermissionAction,
} from "@/core/authorization/permissions.catalog";

export type NavigationItem = {
  title: string;
  route: string;
  description: string;

  /**
   * At least one of these permissions must be
   * present for the item to be visible.
   *
   * When omitted, the item is available to the
   * authenticated user in the active organization.
   */
  permissions?: PermissionAction[];
};

export type NavigationSection = {
  group: string;
  items: NavigationItem[];
};

export const NavigationConfig = {
  CUSTOMER: [
    {
      group: "Experience",
      items: [
        {
          title: "Overview",
          route: "/app",
          description: "Your MARKA command experience",
        },
        {
          title: "MARKA CV",
          route: "/app/cv",
          description: "Create and manage professional CVs",
        },
        {
          title: "AI Assistant",
          route: "/app/assistant",
          description: "Get intelligent assistance inside MARKA",
        },
        {
          title: "Marketplace",
          route: "/app/marketplace",
          description: "Discover products, services and stores",
        },
        {
          title: "Open a Store",
          route: "/app/vendor/products",
          description: "Start a business and manage your product catalogue",
        },
        {
          title: "Messages",
          route: "/app/messages",
          description: "Converse with sellers and manage purchase enquiries",
        },
        {
          title: "Cart",
          route: "/app/cart",
          description: "Review items before checkout",
        },
        {
          title: "Mobility",
          route: "/app/mobility",
          description: "Rides, safety, dispatch and financial flow",
        },
        {
          title: "Professional Services",
          route: "/app/private-services/profile",
          description: "Apply to receive confidential professional requests",
        },
        {
          title: "Request Private Support",
          route: "/app/private-services/new",
          description: "Submit a confidential request to a verified professional",
        },
        {
          title: "Wallet",
          route: "/app/wallet",
          description: "Manage your digital finance",
          permissions: ["WALLET_READ"],
        },
        {
          title: "Support",
          route: "/app/support",
          description: "Open and track support requests inside MARKA",
        },
        {
          title: "Account",
          route: "/app/account",
          description: "Identity, session and access context",
        },
        {
          title: "Compliance",
          route: "/app/compliance",
          description: "KYC, KYD, KYB and verification status",
        },
      ],
    },
    {
      group: "Activity",
      items: [
        {
          title: "Orders",
          route: "/app/orders",
          description: "Track purchases and transactions",
          permissions: ["ORDER_READ"],
        },
        {
          title: "Available Deliveries",
          route: "/app/delivery-agent/offers",
          description: "Review and accept delivery offers",
          permissions: ["DELIVERY_AGENT_OPERATE"],
        },
        {
          title: "My Deliveries",
          route: "/app/delivery-agent/deliveries",
          description: "Operate and track assigned deliveries",
          permissions: ["DELIVERY_AGENT_OPERATE"],
        },
      ],
    },
  ],
  VENDOR: [
    {
      group: "Business",
      items: [
        {
          title: "Command Center",
          route: "/app/vendor",
          description: "Your business command center",
          permissions: ["VENDOR_MANAGE"],
        },
        {
          title: "MARKA CV",
          route: "/app/cv",
          description: "Create and manage professional CVs",
        },
        {
          title: "AI Assistant",
          route: "/app/assistant",
          description: "Get intelligent assistance for your business",
        },
        {
          title: "Mobility",
          route: "/app/mobility",
          description: "Mobility operations and settlements",
        },
        {
          title: "Products",
          route: "/app/vendor/products",
          description: "Manage your catalogue",
          permissions: ["PRODUCT_CREATE", "PRODUCT_UPDATE", "PRODUCT_DELETE"],
        },
        {
          title: "Messages",
          route: "/app/messages",
          description: "Buyer enquiries and order conversations",
        },
        {
          title: "Sales",
          route: "/app/vendor/sales",
          description: "Monitor commercial activity",
          permissions: ["ORDER_READ", "ORDER_MANAGE"],
        },
        {
          title: "Analytics",
          route: "/app/vendor/analytics",
          description: "Business intelligence and insights",
          permissions: ["VENDOR_MANAGE"],
        },
        {
          title: "Support",
          route: "/app/support",
          description: "Open and track support requests inside MARKA",
        },
        {
          title: "Account",
          route: "/app/account",
          description: "Identity, session and access context",
        },
        {
          title: "Compliance",
          route: "/app/compliance",
          description: "KYC, KYD, KYB and verification status",
        },
      ],
    },
  ],
  ADMIN: [
    {
      group: "Administration",
      items: [
        {
          title: "Overview",
          route: "/app/admin",
          description: "Operational areas available to your assigned role",
          permissions: [
            "ADMIN_USERS_READ",
            "ADMIN_SUPPORT_READ",
            "ADMIN_VENDORS_READ",
            "ADMIN_MOBILITY_READ",
            "ADMIN_FREIGHT_READ",
            "ADMIN_TRUST_READ",
            "ADMIN_GROWTH_READ",
            "ADMIN_REPORTS_READ",
            "ADMIN_ADS_READ",
            "ADMIN_LEADS_READ",
            "ADMIN_COMPLIANCE_READ",
            "ADMIN_FINANCE_READ",
          ],
        },
        {
          title: "Mobility",
          route: "/app/mobility/admin",
          description: "Passenger dispatch and operational control",
          permissions: ["ADMIN_MOBILITY_READ", "ADMIN_FREIGHT_READ"],
        },
        {
          title: "Users",
          route: "/app/admin/users",
          description: "Review community accounts",
          permissions: ["ADMIN_USERS_READ"],
        },
        {
          title: "Driver Reviews",
          route: "/app/admin/mobility/drivers",
          description: "Review driver identity, licences and vehicle evidence",
          permissions: ["ADMIN_MOBILITY_REVIEW"],
        },
        {
          title: "Store Approvals",
          route: "/app/admin/vendors",
          description: "Review and activate Marketplace sellers and stores",
          permissions: ["ADMIN_VENDORS_REVIEW"],
        },
        {
          title: "Professional Verification",
          route: "/app/admin/private-professionals",
          description: "Verify private professional profiles",
          permissions: ["ADMIN_PRIVATE_PROFESSIONALS_REVIEW"],
        },
        {
          title: "Compliance",
          route: "/app/admin/compliance",
          description: "Review identity and business compliance",
          permissions: ["ADMIN_COMPLIANCE_READ"],
        },
        {
          title: "Support",
          route: "/app/support",
          description: "Manage customer support requests",
          permissions: ["ADMIN_SUPPORT_READ"],
        },
        {
          title: "Reports",
          route: "/app/admin/reports",
          description: "Platform intelligence",
          permissions: ["ADMIN_REPORTS_READ", "ADMIN_GROWTH_READ"],
        },
        {
          title: "Commercial Leads",
          route: "/app/admin/commercial-leads",
          description: "Partner, merchant and advertising enquiries",
          permissions: ["ADMIN_LEADS_READ"],
        },
        {
          title: "Advertising",
          route: "/app/admin/advertising",
          description: "Review and manage campaign placements",
          permissions: ["ADMIN_ADS_READ"],
        },
        {
          title: "Trust & Safety",
          route: "/app/admin/trust",
          description: "Review conduct signals and safety cases",
          permissions: ["ADMIN_TRUST_READ"],
        },
        {
          title: "Growth Analytics",
          route: "/app/admin/growth",
          description: "Measure platform acquisition and activity",
          permissions: ["ADMIN_GROWTH_READ"],
        },
        {
          title: "Finance Controls",
          route: "/app/admin/finance",
          description: "Read-only financial controls and settlements",
          permissions: ["ADMIN_FINANCE_READ"],
        },
        {
          title: "System",
          route: "/app/admin/system",
          description: "System management",
          permissions: ["SYSTEM_ADMIN"],
        },
      ],
    },
  ],
  DRIVER: [
    {
      group: "Mobility",
      items: [
        { title: "Driver Workspace", route: "/app/driver", description: "Driver operational workspace" },
        { title: "MARKA CV", route: "/app/cv", description: "Create and manage professional CVs" },
        { title: "AI Assistant", route: "/app/assistant", description: "Get intelligent assistance" },
        
        { title: "Support", route: "/app/support", description: "Open and track support requests inside MARKA" },
        { title: "Account", route: "/app/account", description: "Identity, session and access context" },
        { title: "Compliance", route: "/app/compliance", description: "KYC, KYD and verification status" },
      ],
    },
  ],
  DELIVERY_AGENT: [
    {
      group: "Delivery",
      items: [
        { title: "Workspace", route: "/app/delivery-agent", description: "Delivery operations" },
        { title: "MARKA CV", route: "/app/cv", description: "Create and manage professional CVs" },
        { title: "AI Assistant", route: "/app/assistant", description: "Get intelligent assistance" },
        { title: "Available Deliveries", route: "/app/delivery-agent/offers", description: "Review and accept delivery offers", permissions: ["DELIVERY_AGENT_OPERATE"] },
        { title: "My Deliveries", route: "/app/delivery-agent/deliveries", description: "Operate assigned deliveries", permissions: ["DELIVERY_AGENT_OPERATE"] },
        { title: "Support", route: "/app/support", description: "Open and track support requests inside MARKA" },
        { title: "Account", route: "/app/account", description: "Identity, session and access context" },
        { title: "Compliance", route: "/app/compliance", description: "KYC, KYD and verification status" },
      ],
    },
  ],
  PROFESSIONAL: [
    {
      group: "Professional Services",
      items: [
        {
          title: "Professional Profile",
          route: "/app/private-services/profile",
          description: "Manage your professional application and verification",
        },
        {
          title: "Private Requests",
          route: "/app/private-services",
          description: "Review, accept and manage confidential service requests",
        },
        {
          title: "Messages",
          route: "/app/messages",
          description: "Private professional communications",
        },
        {
          title: "Account",
          route: "/app/account",
          description: "Identity, session and access context",
        },
        {
          title: "Compliance",
          route: "/app/compliance",
          description: "Professional verification and compliance status",
        },
      ],
    },
  ],
  SUPER_ADMIN: [
    {
      group: "Control Center",
      items: [
        {
          title: "Everything",
          route: "/app/super-admin",
          description: "Global platform control",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "Trust & Safety",
          route: "/app/super-admin/trust",
          description: "Review conduct violations and record moderation decisions",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "MARKA CV",
          route: "/app/cv",
          description: "Create and manage professional CVs",
        },
        {
          title: "AI Assistant",
          route: "/app/assistant",
          description: "AI assistance for global platform control",
        },
        {
          title: "Mobility",
          route: "/app/mobility/admin",
          description: "Global Mobility operations control",
          permissions: ["ADMIN_ACCESS"],
        },
        {
          title: "Driver Reviews",
          route: "/app/admin/mobility/drivers",
          description: "Global driver and vehicle verification",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "Store Approvals",
          route: "/app/admin/vendors",
          description: "Global Marketplace seller and store approvals",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "Professional Verification",
          route: "/app/admin/private-professionals",
          description: "Global professional verification and eligibility",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "Compliance",
          route: "/app/admin/compliance",
          description: "Global KYC, KYD, KYB and compliance review",
          permissions: ["SYSTEM_ADMIN"],
        },
        {
          title: "Support",
          route: "/app/support",
          description: "Open and track support requests inside MARKA",
        },
        {
          title: "Account",
          route: "/app/account",
          description: "Identity, session and access context",
        },
      ],
    },
  ],
} satisfies Record<string, NavigationSection[]>;