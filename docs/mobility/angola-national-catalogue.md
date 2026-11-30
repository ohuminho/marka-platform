# Angola national Mobility catalogue pipeline

## Scope

The weekly pipeline downloads the current Geofabrik Angola OpenStreetMap extract, filters named settlements and selected public points of interest, converts them to GeoJSON, and builds a candidate MARKA Mobility catalogue.

Included OSM features:
- Settlements: city, town, village, hamlet, isolated dwelling, suburb, neighbourhood and quarter
- Health: hospital, clinic, doctors and pharmacy
- Public services: school, university, college, police, fire station and post office
- Transport: bus station, airport and railway station
- Daily destinations: bank, ATM, market, fuel station, restaurant, cafe, shopping centre, supermarket and hotel/attraction

## Geographic quality controls

- Each feature is converted to a point or polygon representative point.
- Each point must be covered by the Angola country polygon in `src/core/geo/angola-boundary.json`, including Cabinda.
- Features outside Angola and non-point-like geometries are excluded.
- Province is populated only when an explicit OSM `addr:province` tag matches one of the current 21 province names.
- Municipality is populated only when an explicit `addr:municipality` is present together with a recognised province.
- No province or municipality is inferred from the old 18-province administrative boundary data.
- Missing administrative fields remain null rather than being guessed.

The 21 province names follow the Government of Angola's current administrative list. The country has 326 municipalities and 378 communes under Law 14/24 and the territorial coding law 8/25. The OSM extract does not itself guarantee complete or current administrative tags. Municipality names are normalized against the legal list; unmatched values remain null.

## Candidate catalogue, not automatic production import

The generated file `prisma/data/mobility-landmarks-angola-national.json` is a candidate catalogue. The workflow also exports administrative boundary relations so province assignment can be tested against the current 21-province structure. The workflow:
1. downloads the extract and its source timestamp (maximum accepted age: 30 days);
2. filters and validates features;
3. keeps the manually curated Luanda seed;
4. deduplicates stable OSM references and normalized name/municipality pairs;
5. runs builder tests and MARKA's import validator in dry-run mode;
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

The current official structure is 21 provinces, 326 municipalities and 378 communes. The government lists the 21 provinces. Law 8/25 publishes the national territorial unit coding annex. Older open datasets describing 18 provinces and 161 municipalities are not used as the current administrative reference.

## Operational limits

- The country polygon is a generalized cartographic filter, not a legal cadastral boundary.
- A place or POI coordinate must not be presented as an exact vehicle pickup entrance.
- A blank province or municipality means the source did not provide a sufficiently trustworthy current value.
- The report records the source snapshot timestamp and counts by category/province.
