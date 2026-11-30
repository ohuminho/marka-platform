import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function main(): Promise<void> {
  const route = await readFile(
    new URL("../../../src/app/api/mobility/places/search/route.ts", import.meta.url),
    "utf8",
  );
  const component = await readFile(
    new URL("../../../src/frontend/features/mobility/components/MobilityLuxuryExperience.tsx", import.meta.url),
    "utf8",
  );

  // Preserve the user's exact place query and bias results toward Luanda.
  assert.match(route, /url\.searchParams\.set\("q", rawQuery\)/);
  assert.match(route, /url\.searchParams\.set\("lat", "-8\.83"\)/);
  assert.match(route, /url\.searchParams\.set\("lon", "13\.23"\)/);
  assert.doesNotMatch(route, /rawQuery\s*\+\s*", Angola"/);

  // Distinguish service failure from a genuine empty result set.
  assert.match(route, /error: "PLACE_SEARCH_UNAVAILABLE"/);
  assert.match(route, /status: 503/);
  assert.match(route, /error: "AUTHENTICATION_REQUIRED"/);
  assert.match(component, /response\.status === 503/);
  assert.match(component, /response\.status === 401/);
}

void main();
