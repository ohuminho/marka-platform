import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isPointInsideAngola } from "../../../src/core/geo/is-point-inside-angola";

async function main(): Promise<void> {
  const route = await readFile(
    new URL("../../../src/app/api/mobility/places/search/route.ts", import.meta.url),
    "utf8",
  );
  const component = await readFile(
    new URL("../../../src/frontend/features/mobility/components/MobilityLuxuryExperience.tsx", import.meta.url),
    "utf8",
  );
  const mapComponent = await readFile(
    new URL("../../../src/frontend/features/mobility/components/MobilityLiveMap.tsx", import.meta.url),
    "utf8",
  );

  assert.match(route, /url\.searchParams\.set\("q", rawQuery\)/);
  assert.match(route, /url\.searchParams\.set\("lat", "-8\.83"\)/);
  assert.match(route, /url\.searchParams\.set\("lon", "13\.23"\)/);
  assert.doesNotMatch(route, /rawQuery\s*\+\s*", Angola"/);
  assert.match(route, /const prefixPattern = `\$\{query\}%`/);
  assert.match(route, /WHEN "normalizedName" = \$\{query\} THEN 0/);
  assert.match(route, /WHEN "normalizedName" LIKE \$\{prefixPattern\} THEN 1/);
  assert.match(route, /ORDER BY\s+CASE/);

  assert.match(route, /COALESCE\("municipality", ''\)/);
  assert.match(route, /COALESCE\("province", ''\)/);
  assert.match(route, /translate\(lower\(COALESCE\("municipality"/);
  assert.match(route, /translate\(lower\(COALESCE\("province"/);

  assert.equal(isPointInsideAngola(13.24395, -8.82727), true, "Luanda must be inside Angola");
  assert.equal(isPointInsideAngola(15.739, -12.776), true, "Huambo must be inside Angola");
  assert.equal(isPointInsideAngola(12.19, -5.55), true, "Cabinda must be inside Angola");
  assert.equal(isPointInsideAngola(16.94, -12.38), true, "Cuito must be inside Angola");

  assert.equal(isPointInsideAngola(15.31, -4.32), false, "Kinshasa must be outside Angola");
  assert.equal(isPointInsideAngola(11.86, -4.77), false, "Pointe-Noire must be outside Angola");
  assert.equal(isPointInsideAngola(15.7, -17.78), false, "Oshakati must be outside Angola");
  assert.equal(isPointInsideAngola(28.3, -15.4), false, "Lusaka must be outside Angola");
  assert.equal(isPointInsideAngola(Number.NaN, -8.8), false, "invalid coordinates must be rejected");

  assert.match(route, /if \(!isPointInsideAngola\(lon, lat\)\) return \[\]/);
  assert.match(route, /if \(country && !\/angola\/i\.test\(country\)\) return \[\]/);

  assert.match(route, /error: "PLACE_SEARCH_UNAVAILABLE"/);
  assert.match(route, /status: 503/);
  assert.match(route, /error: "AUTHENTICATION_REQUIRED"/);
  assert.match(component, /response\.status === 503/);
  assert.match(component, /response\.status === 401/);
  assert.match(component, /setOrigin\(point\)/);
  assert.match(component, /setDestination\(point\)/);
  assert.match(mapComponent, /map\.on\("click"/);
  assert.match(mapComponent, /onMapPointSelectRef\.current\?\.\(point\)/);
}

void main();
