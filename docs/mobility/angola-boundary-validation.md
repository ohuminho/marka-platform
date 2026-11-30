# Angola boundary validation for Mobility place search

## Purpose

The Photon fallback in `/api/mobility/places/search` must not treat a rectangular bounding box as the national border. The endpoint now validates each returned coordinate against the Angola country polygon. This includes the Cabinda exclave and rejects nearby locations in neighbouring countries.

## Geometry provenance

- Dataset: Natural Earth Admin 0 country geometry, 1:10m.
- Country: Angola (ISO alpha-3 `AGO`, alpha-2 `AO`).
- Upstream distribution: `AshKyd/geojson-regions`, `public/countries/10m/AGO.geojson`.
- Geometry file in this repository: `src/core/geo/angola-boundary.json`.
- Natural Earth vector data is public domain. The upstream project documents that its country geometries are derived from Natural Earth.
- Natural Earth boundaries are generalized cartographic boundaries, not cadastral or legal survey coordinates. They are appropriate for rejecting clearly out-of-country geocoder results, not for legal boundary determinations.

## Runtime behaviour

1. Photon results with invalid coordinates are rejected.
2. Coordinates outside the Angola polygon are rejected.
3. Results with an explicit non-Angola country are rejected even if their coordinates appear inside the polygon.
4. Results without a country property remain eligible only if their coordinates are inside the polygon. This avoids dropping valid local results solely because Photon omitted metadata.
5. The Luanda coordinate bias remains a ranking hint; it does not restrict searches to Luanda.

## Regression coverage

Unit tests cover Luanda, Huambo, Cuito, Cabinda, and nearby foreign locations in the DRC, Republic of the Congo, Namibia, and Zambia, plus invalid coordinates.

## Limitations

This polygon does not supply place names, pickup addresses, municipal centroids, or route data. It is only a country-membership filter. The Mobility landmark catalogue remains a separate, curated dataset.
