import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function main(): Promise<void> {
  const accessRoute = await readFile(
    new URL("../../../src/app/api/admin/owner/access/route.ts", import.meta.url),
    "utf8",
  );
  const authorization = await readFile(
    new URL("../../../src/core/authorization/admin-authorization.ts", import.meta.url),
    "utf8",
  );
  const sessionService = await readFile(
    new URL("../../../src/core/auth/sessions/session.service.ts", import.meta.url),
    "utf8",
  );
  const authorizationService = await readFile(
    new URL("../../../src/core/authorization/authorization.service.ts", import.meta.url),
    "utf8",
  );

  // Owner Console must be protected by the current database-backed session.
  assert.match(accessRoute, /new SessionService\(\)\.validate\(token\)/);
  assert.match(accessRoute, /if \(!session\.isFounder\)/);
  assert.match(sessionService, /session\.user\.isFounder/);
  assert.match(sessionService, /session\.user\.status !== "ACTIVE"/);

  // Only the known operational profiles may be assigned through this endpoint.
  assert.match(accessRoute, /const roleTemplates = \{/);
  assert.match(accessRoute, /SUPPORT_OPERATOR:/);
  assert.match(accessRoute, /MARKETPLACE_OPERATOR:/);
  assert.match(accessRoute, /MOBILITY_OPERATOR:/);
  assert.match(accessRoute, /TRUST_OPERATOR:/);
  assert.match(accessRoute, /ANALYST_READONLY:/);
  assert.match(accessRoute, /FINANCE_AUDITOR_READONLY:/);
  assert.match(accessRoute, /COMPLIANCE_REVIEWER:/);
  assert.match(accessRoute, /name: \{ in: Object\.keys\(roleTemplates\) \}/);
  assert.match(accessRoute, /target\.status !== "ACTIVE"/);
  assert.match(accessRoute, /target\.isFounder \|\| \["SUPER_ADMIN", "SYSTEM_ADMIN"\]/);
  assert.match(accessRoute, /mutationSchema = z\.discriminatedUnion\("action"/);
  assert.match(accessRoute, /\.strict\(\)/);

  // Assignments and revocations must be atomic, organization-scoped and audited.
  assert.match(accessRoute, /await prisma\.\$transaction\(async \(tx\) =>/);
  assert.match(accessRoute, /tx\.organizationMembership\.upsert/);
  assert.match(accessRoute, /tx\.userRole\.upsert/);
  assert.match(accessRoute, /tx\.userRole\.deleteMany/);
  assert.match(accessRoute, /organizationId: auth\.organizationId/);
  assert.match(accessRoute, /ADMIN_ROLE_ASSIGNED/);
  assert.match(accessRoute, /ADMIN_ROLE_REVOKED/);
  assert.match(accessRoute, /ADMIN_ROLE_TEMPLATES_SYNCHRONIZED/);
  assert.match(accessRoute, /Cache-Control.*private, no-store/);

  // Every template permission must be accepted by the central authorization gate.
  const templateSection = accessRoute.split("const roleTemplates = {")[1]?.split("const roleDescriptions")[0] ?? "";\n  const templateActions = [...templateSection.matchAll(/"(ADMIN_[A-Z_]+)"/g)].map((match) => match[1]);
  const supportedActions = new Set([...authorization.matchAll(/"(ADMIN_[A-Z_]+)"/g)].map((match) => match[1]));
  assert.ok(templateActions.length > 0, "Role templates must declare permissions.");
  for (const action of templateActions) {
    assert.ok(supportedActions.has(action), `Template permission ${action} is not supported by the central authorization gate.`);
  }

  // Read-only profiles must never gain write or review capabilities by accident.
  for (const roleName of ["ANALYST_READONLY", "FINANCE_AUDITOR_READONLY"]) {
    const roleBlock = accessRoute.match(new RegExp(`${roleName}: \\[([^\\]]+)\\]`))?.[1];
    assert.ok(roleBlock, `Missing ${roleName} template.`);
    const actions = [...roleBlock.matchAll(/"(ADMIN_[A-Z_]+)"/g)].map((match) => match[1]);
    assert.ok(actions.length > 0, `${roleName} must have at least one permission.`);
    assert.ok(actions.every((action) => action.endsWith("_READ")), `${roleName} must remain strictly read-only.`);
  }

  // Delegated staff authorization must remain separate from founder access.
  assert.match(authorization, /if \(user\.isFounder\)/);
  assert.match(authorization, /organizationMembership\.findFirst/);
  assert.match(authorization, /authorizationService\.hasPermission/);
  assert.match(authorization, /status: "ACTIVE"/);
  assert.match(authorizationService, /organizationId: context\.organizationId/);
  assert.match(authorizationService, /role: \{\s*status: "ACTIVE"/);

  console.log("Owner access security regression tests passed.");
}

void main();
