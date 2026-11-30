# Angola national Mobility catalogue pipeline

## Scope

The weekly pipeline downloads the current Geofabrik Angola OpenStreetMap extract, filters named settlements and selected public points of interest, converts them to GeoJSON, and builds a candidate MARKA Mobility catalogue.

Included OSM features:
- Settlements: city, town, village, hamlet, isolated dwelling, suburb, neighbourhood and quarter
- Health: hospital, clinic, doctors and pharmacy
- Public services: school, university, college, police, fire station and post office
- Transport: bus station, aerodrome and railway station
- Daily destinations: bank, ATM, market, fuel station, restaurant, cafe, shopping centre, supermarket and hotel/attraction

## Geographic quality controls

- Each feature is converted to a point or polygon representative point.
- Each point must be covered by the Angola country polygon in `src/core/geo/angola-boundary.json`, including Cabinda.
- Features outside Angola and non-point-like geometries are excluded.
- Province is assigned from a recognised explicit OSM `addr:province` value when safe under the current 21-province structure; otherwise the builder uses current OSM admin-level-4 province polygons.
- For the provinces created or materially changed by the 2025 division, spatial assignment is enabled only when both sides of the relevant split are present. Incomplete Luanda/Icolo e Bengo, Moxico/Moxico Leste or Cuando/Cubango boundary pairs are not guessed.
- Municipality is populated only when an explicit OSM municipality/city/in-area tag matches the legal municipality reference for the already-recognised province.
- The builder does not currently perform municipality polygon point-in-polygon assignment. Missing municipality values remain null rather than being guessed.
- Province and municipality names are normalised against the legal reference in `prisma/data/angola-administrative-units-2025.json`; unmatched values remain null.

The current legal structure is 21 provinces, 326 municipalities and 378 communes under Law 14/24 and Law 8/25. The OSM extract does not guarantee complete or current administrative tags or boundaries.

## Candidate catalogue, not automatic production import

The generated file `prisma/data/mobility-landmarks-angola-national.json` is a candidate catalogue. The workflow exports OSM administrative relations for province assignment and downloads the Nova DPA municipal polygon layer for municipal spatial enrichment. The workflow:
1. downloads the extract and its source timestamp (maximum accepted age: 30 days);
2. filters and validates features;
3. keeps the manually curated Luanda seed;
4. deduplicates stable OSM references and normalized name/municipality pairs;
5. runs builder and municipal spatial-join tests, then MARKA's import validator in dry-run mode;
6. uploads a short-lived GitHub Actions artifact for inspection;
7. commits the refreshed candidate data and a report only after validation.

It does **not** write to the production database. This is intentional: OSM objects are map features, not field-verified pickup entrances. Before production import, candidates should be reviewed for category quality, duplicate names, administrative placement and coordinate suitability.

## Source and licensing

- Data source: OpenStreetMap contributors, distributed by Geofabrik.
- Primary extract: `https://download.geofabrik.de/africa/angola-latest.osm.pbf`
- Pinned fallback mirror: Hugging Face dataset snapshot `9424ac4df21cc9c14566d1f0ab3a92d17699cf33`, checksum-verified before processing. It is a fallback snapshot, not a live feed.
- Update timestamp: `https://download.geofabrik.de/africa/angola-updates/state.txt`
- OSM data is licensed under the Open Database License (ODbL) 1.0. Attribution is required, and a publicly used derivative database may carry share-alike obligations.
- Attribution: © OpenStreetMap contributors.
- The candidate catalogue is OSM-derived data and must retain source references and ODbL attribution.

## Administrative reference

The current official structure is 21 provinces, 326 municipalities and 378 communes. The Government of Angola's legal nomenclature is kept in `prisma/data/angola-administrative-units-2025.json`. Older open datasets describing 18 provinces and 161 municipalities are not used as the current administrative reference.

The municipal spatial source is the ArcGIS FeatureServer layer `Nova_DPA_Municipios` (layer 0), whose metadata lists polygon geometry and the `Nome_Prov` / `Nome_Munic` fields. Its description states that the new provincial and municipal boundaries are based on the Diário da República, I Série n.º 171, of 5 September 2024. The national pipeline validates all 326 polygons; the first phased run validates the 137 polygons in the seven priority provinces before using them. The service does not publish a clear reuse licence or copyright statement in its layer metadata; its source URL and provenance are recorded, and geometries are not redistributed in the repository. This remains a data-governance item for formal institutional confirmation.

## Operational limits

- The country polygon is a generalized cartographic filter, not a legal cadastral boundary.
- A place or POI coordinate must not be presented as an exact vehicle pickup entrance.
- A blank province or municipality means the source did not provide a sufficiently trustworthy current value.
- The report records the source snapshot timestamp and counts by category/province.
