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
  const routing = await readFile(
    new URL("../../../src/app/api/mobility/routing/geometry/route.ts", import.meta.url),
    "utf8",
  );
  const rideService = await readFile(
    new URL("../../../src/services/mobility/rides/mobility-ride.service.ts", import.meta.url),
    "utf8",
  );
  const freight = await readFile(
    new URL("../../../src/app/api/freight/requests/route.ts", import.meta.url),
    "utf8",
  );
  const driverLocation = await readFile(
    new URL("../../../src/app/api/mobility/driver/location/route.ts", import.meta.url),
    "utf8",
  );
  const driverOnboarding = await readFile(
    new URL("../../../src/app/api/mobility/driver/onboarding/route.ts", import.meta.url),
    "utf8",
  );
  const vehicleOnboarding = await readFile(
    new URL("../../../src/app/api/mobility/driver/vehicle/route.ts", import.meta.url),
    "utf8",
  );
  const complianceUpload = await readFile(
    new URL("../../../src/app/api/compliance/upload/route.ts", import.meta.url),
    "utf8",
  );
  const mobilityMatching = await readFile(
    new URL("../../../src/services/mobility/matching/mobility-matching.service.ts", import.meta.url),
    "utf8",
  );
  const adminDrivers = await readFile(
    new URL("../../../src/app/api/mobility/admin/drivers/route.ts", import.meta.url),
    "utf8",
  );
  const adminDriversPage = await readFile(
    new URL("../../../src/app/app/admin/mobility/drivers/page.tsx", import.meta.url),
    "utf8",
  );
  const driverAvailability = await readFile(
    new URL("../../../src/app/api/mobility/driver/availability/route.ts", import.meta.url),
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
  assert.match(component, /id: "EXECUTIVE", title: "Executivo", detail: "Sedan de luxo/);
  assert.match(component, /serviceTypes = list\.map\(\(item\) => item\.id\)/);
  assert.match(mapComponent, /map\.on\("click"/);
  assert.match(mapComponent, /onMapPointSelectRef\.current\?\.\(point\)/);
  assert.match(routing, /isPointInsideAngola\(parsed\.data\.originLng, parsed\.data\.originLat\)/);
  assert.match(routing, /isPointInsideAngola\(parsed\.data\.destinationLng, parsed\.data\.destinationLat\)/);
  assert.match(rideService, /isPointInsideAngola\(longitude, latitude\)/);
  assert.match(freight, /isPointInsideAngola\(value\.origin\.longitude, value\.origin\.latitude\)/);
  assert.match(freight, /isPointInsideAngola\(value\.destination\.longitude, value\.destination\.latitude\)/);
  assert.match(driverLocation, /isPointInsideAngola\(longitude, latitude\)/);
  assert.match(driverLocation, /DRIVER_LOCATION_OUTSIDE_ANGOLA/);
  assert.match(driverOnboarding, /MOTOTAXI_PROFESSIONAL_CARD/);
  assert.match(driverOnboarding, /primaryVehicle\?\.type === "MOTORCYCLE"/);
  assert.match(vehicleOnboarding, /REQUIRED_MOTORCYCLE_DOCUMENTS/);
  assert.match(vehicleOnboarding, /Comprovativo da vistoria do veículo/);
  assert.match(vehicleOnboarding, /Licença do veículo para exercício da actividade de moto-táxi/);
  assert.match(vehicleOnboarding, /VEHICLE_CATEGORY_CHANGED/);
  assert.match(vehicleOnboarding, /VEHICLE_IDENTIFICATION_MARKINGS/);
  assert.match(vehicleOnboarding, /município e praça\/rotas autorizadas identificados/);
  assert.match(mobilityMatching, /VEHICLE_IDENTIFICATION_MARKINGS/);
  assert.match(adminDrivers, /VEHICLE_IDENTIFICATION_MARKINGS/);
  assert.match(adminDriversPage, /VEHICLE_IDENTIFICATION_MARKINGS/);
  assert.match(driverAvailability, /VEHICLE_IDENTIFICATION_MARKINGS/);
  assert.match(vehicleOnboarding, /AO_DECREE_123_22_MOTOTAXI/);
  assert.match(complianceUpload, /"MOTOTAXI_PROFESSIONAL_CARD"/);
  assert.match(complianceUpload, /MOTOTAXI_VEHICLE_REQUIRED/);
  assert.match(complianceUpload, /verification\.count === 0/);
  assert.match(complianceUpload, /MOTOTAXI_CARD_EXPIRY_REQUIRED/);
  assert.match(complianceUpload, /MOTOTAXI_VEHICLE_LICENSE_EXPIRY_REQUIRED/);
  assert.match(driverOnboarding, /expiryRequired/);
  assert.match(mobilityMatching, /currentVerifiedDocument\("MOTOTAXI_PROFESSIONAL_CARD"\)/);
  assert.match(mobilityMatching, /vehicle: \{ type: "MOTORCYCLE" \}/);
  assert.match(adminDrivers, /MOTORCYCLE_DRIVER_DOCUMENTS/);
  assert.match(adminDrivers, /primaryVehicle\?\.type === "MOTORCYCLE"/);
  assert.match(adminDriversPage, /driver\.vehicle\?\.type === "MOTORCYCLE"/);
  assert.match(adminDriversPage, /MOTOTAXI_PROFESSIONAL_CARD/);
  assert.match(adminDriversPage, /Vistoria do veículo moto-táxi/);
  assert.match(driverAvailability, /primaryVehicle\?\.type === "MOTORCYCLE"/);
  assert.match(driverAvailability, /"MOTOTAXI_PROFESSIONAL_CARD"/);
  assert.equal(isPointInsideAngola(13.24395, -8.82727), true, "valid passenger GPS in Luanda must be accepted");
  assert.equal(isPointInsideAngola(15.31, -4.32), false, "a map selection in Kinshasa must be rejected");
}

void main();
