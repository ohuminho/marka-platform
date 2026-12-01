"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { usePlatformPreferences } from "@/frontend/providers/preferences/PlatformPreferencesProvider";
import { translateNavigationText } from "@/frontend/providers/preferences/platform-i18n";

import {
  useAuth,
} from "@/frontend/providers/auth/AuthProvider";

import {
  NavigationConfig,
  type NavigationSection,
} from "./navigation.config";

const icons: Record<
  string,
  React.ReactNode
> = {
  "AI Assistant": (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M12 3.5 13.7 9l5.3 1.7-5.3 1.7-1.7 5.3-1.7-5.3L5 10.7 10.3 9 12 3.5Z" />
      <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15Z" />
    </svg>
  ),
  Overview: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect
        x="3.5"
        y="3.5"
        width="7"
        height="7"
        rx="1.5"
      />
      <rect
        x="13.5"
        y="3.5"
        width="7"
        height="7"
        rx="1.5"
      />
      <rect
        x="3.5"
        y="13.5"
        width="7"
        height="7"
        rx="1.5"
      />
      <rect
        x="13.5"
        y="13.5"
        width="7"
        height="7"
        rx="1.5"
      />
    </svg>
  ),

  Marketplace: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 9.5h16" />
      <path d="M5.5 9.5 7 4h10l1.5 5.5" />
      <path d="M5 9.5v9.5h14V9.5" />
      <path d="M9 19v-5h6v5" />
    </svg>
  ),

  Wallet: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <rect
        x="3.5"
        y="5.5"
        width="17"
        height="13"
        rx="2.5"
      />
      <path d="M3.5 9h17" />
      <path d="M16 13h2.5" />
    </svg>
  ),

  Orders: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M6 4.5h12v15H6z" />
      <path d="M9 8h6" />
      <path d="M9 12h6" />
      <path d="M9 16h4" />
    </svg>
  ),

  "Command Center": (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 18V9" />
      <path d="M10 18V5" />
      <path d="M16 18v-7" />
      <path d="M22 18V3" />
    </svg>
  ),

  Products: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="m12 3 8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
      <path d="m4 7.5 8 4.5 8-4.5" />
      <path d="M12 12v9" />
    </svg>
  ),

  Sales: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M5 19V10" />
      <path d="M12 19V5" />
      <path d="M19 19v-7" />
    </svg>
  ),

  Analytics: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 19.5h16" />
      <path d="m6 16 4-5 3 3 5-7" />
      <circle
        cx="6"
        cy="16"
        r="1"
      />
      <circle
        cx="10"
        cy="11"
        r="1"
      />
      <circle
        cx="13"
        cy="14"
        r="1"
      />
      <circle
        cx="18"
        cy="7"
        r="1"
      />
    </svg>
  ),

  Users: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle
        cx="9"
        cy="8"
        r="3"
      />
      <path d="M3.5 19c.6-3.3 2.4-5 5.5-5s4.9 1.7 5.5 5" />
      <path d="M15 5.5a3 3 0 0 1 0 5.8" />
      <path d="M16 14c2.3.5 3.7 2.1 4.5 5" />
    </svg>
  ),

  Reports: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M6 3.5h9l3 3V20.5H6z" />
      <path d="M14 3.5v4h4" />
      <path d="M9 12h6" />
      <path d="M9 16h6" />
    </svg>
  ),

  System: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle
        cx="12"
        cy="12"
        r="3"
      />
      <path d="M19.4 15a1.8 1.8 0 0 0 .36 2l.05.05-1.8 1.8-.05-.05a1.8 1.8 0 0 0-2-.36 1.8 1.8 0 0 0-1.1 1.65v.1h-2.55v-.1a1.8 1.8 0 0 0-1.1-1.65 1.8 1.8 0 0 0-2 .36l-.05.05-1.8-1.8.05-.05a1.8 1.8 0 0 0 .36-2 1.8 1.8 0 0 0-1.65-1.1h-.1v-2.55h.1a1.8 1.8 0 0 0 1.65-1.1 1.8 1.8 0 0 0-.36-2l-.05-.05 1.8-1.8.05.05a1.8 1.8 0 0 0 2 .36 1.8 1.8 0 0 0 1.1-1.65v-.1h2.55v.1a1.8 1.8 0 0 0 1.1 1.65 1.8 1.8 0 0 0 2-.36l.05-.05 1.8 1.8-.05.05a1.8 1.8 0 0 0-.36 2 1.8 1.8 0 0 0 1.65 1.1h.1v2.55h-.1a1.8 1.8 0 0 0-1.65 1.1Z" />
    </svg>
  ),

  Everything: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <circle
        cx="12"
        cy="12"
        r="8.5"
      />
      <path d="M12 3.5v17" />
      <path d="M3.5 12h17" />
      <path d="M6 6c3.5 2.5 8.5 2.5 12 0" />
      <path d="M6 18c3.5-2.5 8.5-2.5 12 0" />
    </svg>
  ),
  Messages: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z" />
      <path d="M8 8h8M8 11.5h5" />
    </svg>
  ),
  Support: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H11l-4.5 4v-4H6.5A2.5 2.5 0 0 1 4 13.5z" />
      <path d="M8 8h8M8 11.5h5" />
    </svg>
  ),
};

export default function Sidebar() {
  const pathname = usePathname();
  const { language } = usePlatformPreferences();
  const translate = (value: string) => translateNavigationText(language, value);

  const {
    user,
    organizations,
    activeOrganization,
    authorization,
    loading,
    setActiveOrganization,
    hasAnyPermission,
  } = useAuth();

  // Delegated staff receive the administration workspace from their
  // organization-scoped RBAC roles, even when their base account role is CUSTOMER.
  const delegatedAdminRoles = [
    "SUPPORT_OPERATOR",
    "MARKETPLACE_OPERATOR",
    "MOBILITY_OPERATOR",
    "TRUST_OPERATOR",
    "ANALYST_READONLY",
    "FINANCE_AUDITOR_READONLY",
    "COMPLIANCE_REVIEWER",
  ];
  const hasDelegatedAdminRole = authorization.roles.some((roleName) =>
    delegatedAdminRoles.includes(roleName)
  );
  const role =
    user?.isFounder
      ? "SUPER_ADMIN"
      : hasDelegatedAdminRole || user?.role === "ADMIN"
        ? "ADMIN"
        : user?.role || "CUSTOMER";

  const configuredSections: NavigationSection[] =
    (NavigationConfig[
      role as keyof typeof NavigationConfig
    ] ||
      NavigationConfig.CUSTOMER) as NavigationSection[];

  const sections: NavigationSection[] =
    configuredSections
      .map((section) => ({
        ...section,
        items: section.items.filter((item) => {
          const permissions =
            "permissions" in item
              ? item.permissions
              : undefined;

          return (
            Boolean(user?.isFounder) ||
            !permissions ||
            permissions.length === 0 ||
            hasAnyPermission(permissions)
          );
        }),
      }))
      .filter(
        (section) =>
          section.items.length > 0
      );

  const handleOrganizationChange =
    async (
      event: React.ChangeEvent<HTMLSelectElement>
    ) => {
      const organizationId =
        event.target.value;

      if (
        !organizationId ||
        organizationId ===
          activeOrganization?.id
      ) {
        return;
      }

      try {
        await setActiveOrganization(
          organizationId
        );
      } catch (error) {
        console.error(
          "[SIDEBAR_ORGANIZATION_CHANGE_ERROR]",
          error
        );
      }
    };

  return (
    <aside
      className="
        sticky
        top-0
        hidden
        h-screen
        w-[248px]
        shrink-0
        overflow-y-auto
        border-r
        border-[var(--theme-border)]
        bg-[color-mix(in_srgb,var(--theme-background)_82%,transparent)]
        px-5
        py-7
        backdrop-blur-3xl
        lg:block
      "
    >
      <div className="flex h-full flex-col">
        <div className="px-2">
          <Link
            href="/app"
            className="
              group
              block
              rounded-2xl
              transition-opacity
              duration-300
              hover:opacity-90
            "
          >
            <div className="flex items-center gap-3">
              <div
                className="
                  relative
                  flex
                  h-10
                  w-10
                  items-center
                  justify-center
                  overflow-hidden
                  rounded-xl
                  border
                  border-[var(--theme-border)]
                  bg-[var(--theme-surface)]
                  shadow-[0_10px_30px_rgba(0,0,0,0.4)]
                "
              >
                <div
                  className="
                    absolute
                    inset-0
                    bg-[radial-gradient(circle_at_30%_20%,rgba(255,255,255,0.22),transparent_55%)]
                  "
                />

                <span
                  className="
                    relative
                    text-sm
                    font-semibold
                    tracking-[0.16em]
                    text-[var(--theme-text)]
                  "
                >
                  M
                </span>
              </div>

              <div>
                <p
                  className="
                    bg-gradient-to-b
                    from-[var(--theme-text)]
                    to-[var(--theme-text-muted)]
                    bg-clip-text
                    text-[17px]
                    font-semibold
                    tracking-[0.22em]
                    text-transparent
                  "
                >
                  MARKA
                </p>

                <p
                  className="
                    mt-0.5
                    text-[9px]
                    uppercase
                    tracking-[0.25em]
                    text-[color-mix(in_srgb,var(--theme-text)_30%,transparent)]
                  "
                >
                  {translate("Global Platform")}
                </p>
              </div>
            </div>
          </Link>
        </div>

        {organizations.length > 0 && (
          <div className="mt-5 px-2">
            <label
              htmlFor="marka-active-organization"
              className="
                mb-2
                block
                text-[9px]
                font-semibold
                uppercase
                tracking-[0.25em]
                text-[color-mix(in_srgb,var(--theme-text)_25%,transparent)]
              "
            >
              {translate("Organization")}
            </label>

            <div className="relative">
              <select
                id="marka-active-organization"
                value={
                  activeOrganization?.id ??
                  ""
                }
                onChange={
                  handleOrganizationChange
                }
                disabled={loading}
                className="
                  w-full
                  appearance-none
                  rounded-[10px]
                  border-0
                  border-b
                  border-[color-mix(in_srgb,var(--theme-border)_82%,transparent)]
                  bg-transparent
                  px-0
                  py-2.5
                  pr-8
                  text-[11px]
                  text-[color-mix(in_srgb,var(--theme-text)_70%,transparent)]
                  outline-none
                  transition
                  focus:border-[var(--theme-accent)]
                  disabled:cursor-wait
                  disabled:opacity-50
                "
              >
                {organizations.map(
                  (organization) => (
                    <option
                      key={organization.id}
                      value={
                        organization.id
                      }
                      className="bg-[var(--theme-background)]"
                    >
                      {organization.name}
                    </option>
                  )
                )}
              </select>

              <span
                aria-hidden="true"
                className="
                  pointer-events-none
                  absolute
                  right-1
                  top-1/2
                  -translate-y-1/2
                  text-[9px]
                  text-[color-mix(in_srgb,var(--theme-text)_30%,transparent)]
                "
              >
                ▼
              </span>
            </div>

            {activeOrganization && (
              <p className="mt-1.5 truncate text-[8px] uppercase tracking-[0.14em] text-[color-mix(in_srgb,var(--theme-text)_20%,transparent)]">
                {activeOrganization.slug}
              </p>
            )}
          </div>
        )}

        <div
          className="
            mx-3
            my-8
            h-px
            bg-gradient-to-r
            from-transparent
            via-[var(--theme-border)]
            to-transparent
          "
        />

        <nav
          className="flex-1 space-y-6"
          aria-label={translate("MARKA navigation")}
        >
          {sections.map(
            (section) => (
              <div
                key={section.group}
              >
                <p
                  className="
                    mb-2
                    px-2
                    text-[9px]
                    font-semibold
                    uppercase
                    tracking-[0.28em]
                    text-[color-mix(in_srgb,var(--theme-text)_25%,transparent)]
                  "
                >
                  {translate(section.group)}
                </p>

                <div className="space-y-0.5">
                  {section.items.map(
                    (item) => {
                      const isActive =
                        pathname ===
                          item.route ||
                        (item.route !==
                          "/app" &&
                          pathname.startsWith(
                            `${item.route}/`
                          ));

                      return (
                        <Link
                          key={
                            item.route
                          }
                          href={
                            item.route
                          }
                          aria-current={
                            isActive
                              ? "page"
                              : undefined
                          }
                          className={`
                            group
                            relative
                            flex
                            items-center
                            gap-3
                            rounded-2xl
                            border
                            px-3
                            py-3
                            transition-all
                            duration-300
                            ${
                              isActive
                                ? "border-[var(--theme-border)] bg-[var(--theme-surface-strong)] text-[var(--theme-text)] shadow-[0_12px_35px_rgba(0,0,0,0.22)]"
                                : "border-transparent text-[color-mix(in_srgb,var(--theme-text)_45%,transparent)] hover:border-[var(--theme-border)] hover:bg-[var(--theme-surface)] hover:text-[color-mix(in_srgb,var(--theme-text)_80%,transparent)]"
                            }
                          `}
                        >
                          {isActive && (
                            <span
                              aria-hidden="true"
                              className="
                                absolute
                                -left-px
                                top-1/2
                                h-7
                                w-px
                                -translate-y-1/2
                                bg-[var(--theme-text)]
                                shadow-[0_0_12px_rgba(255,255,255,0.7)]
                              "
                            />
                          )}

                          <span
                            className={`
                              flex
                              h-9
                              w-9
                              shrink-0
                              items-center
                              justify-center
                              rounded-xl
                              border
                              transition-all
                              duration-300
                              ${
                                isActive
                                  ? "border-[var(--theme-border)] bg-[var(--theme-surface-strong)] text-[var(--theme-text)]"
                                  : "border-[var(--theme-border)] bg-[color-mix(in_srgb,var(--theme-text)_2%,transparent)] text-[color-mix(in_srgb,var(--theme-text)_35%,transparent)] group-hover:border-[var(--theme-border)] group-hover:text-[color-mix(in_srgb,var(--theme-text)_65%,transparent)]"
                              }
                            `}
                          >
                            <span className="h-[17px] w-[17px]">
                              {icons[
                                translate(item.title)
                              ] ||
                                icons.Overview}
                            </span>
                          </span>

                          <span className="min-w-0">
                            <span
                              className={`
                                block
                                truncate
                                text-[12px]
                                font-medium
                                ${
                                  isActive
                                    ? "text-[var(--theme-text)]"
                                    : "text-[color-mix(in_srgb,var(--theme-text)_55%,transparent)] group-hover:text-[color-mix(in_srgb,var(--theme-text)_85%,transparent)]"
                                }
                              `}
                            >
                              {
                                item.title
                              }
                            </span>

                            <span
                              className="
                                mt-0.5
                                block
                                truncate
                                text-[9px]
                                text-[color-mix(in_srgb,var(--theme-text)_25%,transparent)]
                                transition-colors
                                group-hover:text-[color-mix(in_srgb,var(--theme-text)_35%,transparent)]
                              "
                            >
                              {
                                translate(item.description)
                              }
                            </span>
                          </span>
                        </Link>
                      );
                    }
                  )}
                </div>
              </div>
            )
          )}

          {sections.length ===
            0 && (
            <div className="px-3">
              <p className="text-[11px] leading-5 text-[color-mix(in_srgb,var(--theme-text)_30%,transparent)]">
                {translate("No operational capabilities are available for the active organization.")}
              </p>
            </div>
          )}
        </nav>

        <div className="mt-5">
          <div
            className="
              relative
              overflow-hidden
              rounded-2xl
              border
              border-[var(--theme-border)]
              bg-[var(--theme-surface)]
              px-4
              py-4
            "
          >
            <div
              aria-hidden="true"
              className="
                absolute
                -right-8
                -top-8
                h-24
                w-24
                rounded-full
                bg-[var(--theme-surface)]
                blur-2xl
              "
            />

            <p
              className="
                relative
                text-[9px]
                uppercase
                tracking-[0.25em]
                text-[color-mix(in_srgb,var(--theme-text)_25%,transparent)]
              "
            >
              {translate("MARKA Status")}
            </p>

            <div className="relative mt-3 flex items-center gap-2">
              <span
                className="
                  h-1.5
                  w-1.5
                  rounded-full
                  bg-[var(--theme-text)]
                  shadow-[0_0_10px_rgba(255,255,255,0.7)]
                "
              />

              <span className="text-[11px] text-[color-mix(in_srgb,var(--theme-text)_50%,transparent)]">
                {translate("Platform operational")}
              </span>
            </div>

            {authorization.organizationId && (
              <p className="relative mt-2 truncate text-[9px] text-[color-mix(in_srgb,var(--theme-text)_20%,transparent)]">
                {authorization.roles.join(
                  " · "
                )}
              </p>
            )}
          </div>
        </div>
      </div>
    </aside>
  );
}
