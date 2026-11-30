import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

async function main(): Promise<void> {
  const source = await readFile(
    new URL("../../../src/frontend/features/mobility/components/MobilityLuxuryExperience.tsx", import.meta.url),
    "utf8",
  );

  // The interactive map must have its own viewport, ending before the panel.
  assert.match(source, /data-testid="mobility-map-viewport"/);
  assert.match(source, /data-testid="mobility-request-panel"/);
  assert.match(source, /lg:bottom-0 lg:right-\[480px\]/);

  // Every mobile panel state must reserve the same vertical space in the map.
  for (const [panelHeight, mapGap] of [
    ["34dvh,320px", "bottom-[min(34dvh,320px)]"],
    ["72dvh,680px", "bottom-[min(72dvh,680px)]"],
  ]) {
    assert.ok(source.includes(mapGap), `Map viewport must reserve space for panel state ${panelHeight}`);
    assert.ok(source.includes(`max-h-[min(${panelHeight})]`), `Panel and map reservation must stay aligned for ${panelHeight}`);
  }

  // Map-pick mode must collapse to a short, usable status strip.
  assert.match(source, /mapPickMode\s*\?\s*"bottom-\[88px\] sm:bottom-\[100px\]/);
  assert.match(source, /mapPickMode \? "max-h-\[88px\] overflow-hidden/);
  assert.match(source, /mapPickMode \? "mb-0 h-4" : "mb-4 h-7"/);
  assert.match(source, /Cancelar selecção no mapa/);
  assert.match(source, /setSheetMinimized\(next !== null\)/);
  assert.match(source, /setSheetMinimized\(false\);\s*setSheetExpanded\(false\);\s*setRoute\(null\)/);

  // Manual minimization must leave only the compact panel handle/header visible.
  assert.match(source, /sheetMinimized\s*\? "bottom-\[68px\] sm:bottom-\[80px\]/);
  assert.match(source, /sheetMinimized\s*\? "max-h-\[68px\] overflow-hidden/);
  assert.match(source, /setSheetMinimized\(true\)/);
  assert.match(source, /Restaurar painel de pedido/);

  // The map is rendered inside the reserved viewport, not as a full-screen
  // sibling underneath the request panel.
  assert.match(
    source,
    /data-testid="mobility-map-viewport"[\s\S]*?<MobilityLiveMap[\s\S]*?<\/div>[\s\S]*?data-testid="mobility-request-panel"/,
  );
}

void main();
