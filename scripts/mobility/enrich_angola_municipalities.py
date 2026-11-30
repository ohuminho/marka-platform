#!/usr/bin/env python3
"""Spatially enrich MARKA Angola candidate landmarks with current municipality polygons.

Boundary source is validated against the current legal municipality reference; this phase is limited to seven priority provinces, with database-safe deduplication and an auditable report.
"""
from __future__ import annotations

import argparse
import json
import re
import unicodedata
from collections import Counter
from pathlib import Path
from typing import Any

from shapely import make_valid
from shapely.geometry import Point, shape
from shapely.ops import unary_union
from shapely.strtree import STRtree

SOURCE_URL = (
    "https://services.arcgis.com/uHAHKfH1Z5ye1Oe0/arcgis/rest/services/"
    "Nova_Divisao_Administrativa_de_Angola_WFL1/FeatureServer/0"
)
EXPECTED_MUNICIPALITIES = 326
PRIORITY_PROVINCES = {
    "Luanda", "Icolo e Bengo", "Benguela", "Huíla",
    "Huambo", "Cuanza-Sul", "Malanje",
}


def normalize(value: Any) -> str:
    if not isinstance(value, str):
        return ""
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", value.lower())).strip()


def legal_municipalities(reference: dict[str, Any], allowed_provinces: set[str] | None = None) -> dict[tuple[str, str], tuple[str, str]]:
    result: dict[tuple[str, str], tuple[str, str]] = {}
    for province_item in reference.get("provinces", []):
        province = str(province_item.get("name", "")).strip()
        if allowed_provinces is not None and province not in allowed_provinces:
            continue
        for municipality in province_item.get("municipalities", []):
            if not isinstance(municipality, str) or not municipality.strip():
                continue
            key = (normalize(province), normalize(municipality))
            if key in result:
                raise ValueError(f"Duplicate municipality in legal reference: {province} / {municipality}")
            result[key] = (province, municipality.strip())
    return result


def prepare_municipality_polygons(
    collection: dict[str, Any],
    legal_index: dict[tuple[str, str], tuple[str, str]],
    expected_count: int = EXPECTED_MUNICIPALITIES,
    allowed_province_keys: set[str] | None = None,
):
    if collection.get("type") != "FeatureCollection":
        raise ValueError("Municipality boundary source is not a GeoJSON FeatureCollection.")

    polygons = []
    pairs = set()
    unmatched = []
    invalid = []
    repaired_geometry_count = 0
    for feature in collection.get("features", []):
        props = feature.get("properties") or {}
        source_province = props.get("Nome_Prov")
        source_municipality = props.get("Nome_Munic")
        province_key = normalize(source_province)
        if allowed_province_keys is not None and province_key not in allowed_province_keys:
            continue
        # ArcGIS appends locality/commune qualifiers in parentheses to some municipality names.
        source_municipality_base = re.sub(r"\s*\([^)]*\)\s*$", "", str(source_municipality or "")).strip()
        key = (province_key, normalize(source_municipality_base))
        canonical = legal_index.get(key)
        if not canonical:
            unmatched.append((source_province, source_municipality))
            continue
        if key in pairs:
            raise ValueError(f"Duplicate polygon for municipality: {source_province} / {source_municipality}")
        geometry_data = feature.get("geometry")
        if not geometry_data:
            invalid.append((source_province, source_municipality, "missing geometry"))
            continue
        try:
            geometry = shape(geometry_data)
        except Exception as error:
            invalid.append((source_province, source_municipality, str(error)))
            continue
        if geometry.is_empty or geometry.geom_type not in ("Polygon", "MultiPolygon"):
            invalid.append((source_province, source_municipality, f"empty or non-polygon geometry ({geometry.geom_type})"))
            continue
        if not geometry.is_valid:
            repaired = make_valid(geometry)
            if repaired.geom_type == "GeometryCollection":
                polygon_parts = [
                    part for part in repaired.geoms
                    if part.geom_type in ("Polygon", "MultiPolygon") and not part.is_empty
                ]
                if polygon_parts:
                    repaired = unary_union(polygon_parts)
            if repaired.geom_type not in ("Polygon", "MultiPolygon") or repaired.is_empty or not repaired.is_valid:
                invalid.append((source_province, source_municipality, f"geometry repair failed ({repaired.geom_type})"))
                continue
            geometry = repaired
            repaired_geometry_count += 1
        min_x, min_y, max_x, max_y = geometry.bounds
        if min_x < -180 or max_x > 180 or min_y < -90 or max_y > 90:
            raise ValueError(
                "Municipality polygons are not in WGS84 longitude/latitude despite the outSR=4326 request."
            )
        pairs.add(key)
        polygons.append((geometry, canonical[0], canonical[1]))

    if unmatched:
        sample = "; ".join(f"{p}/{m}" for p, m in unmatched[:8])
        raise ValueError(f"{len(unmatched)} municipality features do not match the legal reference: {sample}")
    if invalid:
        sample = "; ".join(f"{p}/{m}: {reason}" for p, m, reason in invalid[:5])
        raise ValueError(f"{len(invalid)} municipality polygons are invalid: {sample}")
    if len(polygons) != expected_count or len(pairs) != expected_count:
        raise ValueError(
            f"Expected exactly {expected_count} unique valid municipality polygons; "
            f"received {len(polygons)} features / {len(pairs)} unique legal municipalities."
        )
    if len(legal_index) != expected_count:
        raise ValueError(f"Legal reference must contain {expected_count} municipalities; found {len(legal_index)}.")

    geometries = [item[0] for item in polygons]
    return STRtree(geometries), polygons, repaired_geometry_count


def deduplicate_import_keys(records: list[dict[str, Any]]) -> tuple[list[dict[str, Any]], int]:
    """Merge records that become identical under MARKA's database uniqueness key."""
    unique: dict[tuple[str, str, str], dict[str, Any]] = {}
    duplicates_merged = 0
    for record in records:
        key = (
            str(record.get("countryCode") or "AO").upper(),
            normalize(record.get("name")),
            normalize(record.get("municipality") or ""),
        )
        current = unique.get(key)
        if current is None:
            unique[key] = dict(record)
            continue

        aliases = list(current.get("aliases") or [])
        seen = set(aliases)
        for alias in list(record.get("aliases") or []):
            normalized_alias = normalize(alias)
            if normalized_alias and normalized_alias != key[1] and normalized_alias not in seen:
                aliases.append(normalized_alias)
                seen.add(normalized_alias)
        current["aliases"] = aliases[:20]
        duplicates_merged += 1

    return list(unique.values()), duplicates_merged


def enrich_records(
    records: list[dict[str, Any]],
    municipality_collection: dict[str, Any],
    administrative_reference: dict[str, Any],
    expected_count: int = EXPECTED_MUNICIPALITIES,
    allowed_provinces: set[str] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    legal_index = legal_municipalities(administrative_reference, allowed_provinces)
    allowed_province_keys = {normalize(name) for name in allowed_provinces} if allowed_provinces else None
    tree, polygons, repaired_geometry_count = prepare_municipality_polygons(
        municipality_collection, legal_index, expected_count, allowed_province_keys
    )
    stats = Counter()
    conflict_examples = []
    enriched = []

    for original in records:
        record = dict(original)
        try:
            point = Point(float(record["longitude"]), float(record["latitude"]))
        except (KeyError, TypeError, ValueError):
            stats["invalid_coordinates"] += 1
            enriched.append(record)
            continue

        candidate_indices = tree.query(point)
        matches = []
        for index in candidate_indices:
            geometry, province, municipality = polygons[int(index)]
            if geometry.covers(point):
                matches.append((province, municipality))
        matches = sorted(set(matches))

        if not matches:
            stats["outside_municipal_polygons"] += 1
            enriched.append(record)
            continue
        if len(matches) != 1:
            stats["ambiguous_boundary_points"] += 1
            enriched.append(record)
            continue

        spatial_province, spatial_municipality = matches[0]
        existing_province = str(record.get("province") or "").strip()
        existing_municipality = str(record.get("municipality") or "").strip()
        province_conflict = bool(existing_province) and normalize(existing_province) != normalize(spatial_province)
        municipality_conflict = bool(existing_municipality) and normalize(existing_municipality) != normalize(spatial_municipality)

        aliases = list(record.get("aliases") or [])
        if province_conflict or municipality_conflict:
            stats["administrative_conflicts_corrected"] += 1
            if len(conflict_examples) < 50:
                conflict_examples.append({
                    "name": record.get("name"),
                    "sourceRef": record.get("sourceRef"),
                    "previousProvince": existing_province or None,
                    "currentProvince": spatial_province,
                    "previousMunicipality": existing_municipality or None,
                    "currentMunicipality": spatial_municipality,
                })
            for old_value in (existing_municipality, existing_province):
                normalized_old = normalize(old_value)
                if normalized_old and normalized_old not in aliases:
                    aliases.append(normalized_old)
            record["province"] = spatial_province
            record["municipality"] = spatial_municipality
            for alias in (spatial_municipality, spatial_province):
                normalized_alias = normalize(alias)
                if normalized_alias and normalized_alias not in aliases:
                    aliases.append(normalized_alias)
            record["aliases"] = aliases[:20]
        elif existing_municipality:
            stats["already_assigned"] += 1
        else:
            record["province"] = spatial_province
            record["municipality"] = spatial_municipality
            for alias in (spatial_municipality, spatial_province):
                normalized_alias = normalize(alias)
                if normalized_alias and normalized_alias not in aliases:
                    aliases.append(normalized_alias)
            record["aliases"] = aliases[:20]
            stats["assigned"] += 1
        enriched.append(record)

    enriched, duplicates_merged = deduplicate_import_keys(enriched)
    stats["repaired_source_geometries"] = repaired_geometry_count
    stats["duplicates_merged_for_database_uniqueness"] = duplicates_merged
    stats["administrative_conflict_examples"] = conflict_examples
    return enriched, dict(stats)


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--catalogue", required=True)
    parser.add_argument("--municipality-geojson", required=True)
    parser.add_argument("--administrative-units", required=True)
    parser.add_argument("--report", required=True)
    parser.add_argument("--priority-scope", action="store_true")
    args = parser.parse_args()

    catalogue_path = Path(args.catalogue)
    report_path = Path(args.report)
    records = json.loads(catalogue_path.read_text(encoding="utf-8"))
    municipality_geojson = json.loads(Path(args.municipality_geojson).read_text(encoding="utf-8"))
    administrative_reference = json.loads(Path(args.administrative_units).read_text(encoding="utf-8"))

    allowed_provinces = PRIORITY_PROVINCES if args.priority_scope else None
    expected_count = len(legal_municipalities(administrative_reference, allowed_provinces))
    if not args.priority_scope and expected_count != EXPECTED_MUNICIPALITIES:
        raise ValueError(f"Legal reference must contain {EXPECTED_MUNICIPALITIES} municipalities; found {expected_count}.")
    enriched, stats = enrich_records(
        records, municipality_geojson, administrative_reference,
        expected_count=expected_count, allowed_provinces=allowed_provinces,
    )
    report = json.loads(report_path.read_text(encoding="utf-8"))
    previous_spatial_join = report.get("municipalitySpatialJoin")
    if previous_spatial_join and "municipalitySpatialJoinInitialRun" not in report:
        report["municipalitySpatialJoinInitialRun"] = previous_spatial_join
    pre_dedupe_count = report.get("finalRecordCount")
    if pre_dedupe_count is not None and pre_dedupe_count != len(enriched):
        report["preMunicipalityDedupeRecordCount"] = pre_dedupe_count
    report["finalRecordCount"] = len(enriched)
    report["recordsByCategory"] = dict(sorted(Counter(item.get("category") or "PLACE" for item in enriched).items()))
    report["municipalitySpatialJoin"] = {
        "source": SOURCE_URL,
        "sourceDescription": "Nova DPA municipal polygon layer; source metadata states it is based on the 5 September 2024 Official Gazette.",
        "sourceFeatureCount": len(municipality_geojson.get("features", [])),
        "legalMunicipalityCount": expected_count,
        "scopeProvinces": sorted(allowed_provinces) if allowed_provinces else "ALL_21_PROVINCES",
        "assignmentMethod": "WGS84 point-in-polygon; only a single unambiguous covering municipality is accepted.",
        "conflictPolicy": "A unique current-DPA polygon match is authoritative; previous OSM province/municipality tags are retained as normalized aliases and the correction is recorded in the audit.",
        **stats,
    }
    report["recordsWithMunicipality"] = sum(1 for item in enriched if item.get("municipality"))
    report["recordsWithoutMunicipality"] = len(enriched) - report["recordsWithMunicipality"]
    report["recordsWithoutProvince"] = sum(1 for item in enriched if not item.get("province"))
    report["recordsByProvince"] = dict(sorted(Counter(item.get("province") or "UNASSIGNED" for item in enriched).items()))
    coverage = {}
    for item in enriched:
        province = item.get("province") or "UNASSIGNED"
        province_counts = coverage.setdefault(province, {"total": 0, "withMunicipality": 0, "withoutMunicipality": 0})
        province_counts["total"] += 1
        province_counts["withMunicipality" if item.get("municipality") else "withoutMunicipality"] += 1
    report["municipalityCoverageByProvince"] = dict(sorted(coverage.items()))
    unresolved_priority = [
        {
            "name": item.get("name"),
            "sourceRef": item.get("sourceRef"),
            "province": item.get("province"),
            "latitude": item.get("latitude"),
            "longitude": item.get("longitude"),
        }
        for item in enriched
        if allowed_provinces and item.get("province") in allowed_provinces and not item.get("municipality")
    ]
    report["unresolvedPriorityMunicipalityCount"] = len(unresolved_priority)
    report["unresolvedPriorityMunicipalityExamples"] = unresolved_priority[:100]
    report.setdefault("limitations", []).append(
        "Municipalities are spatially assigned only when exactly one valid municipal polygon covers the point; conflicting previous OSM administrative tags are corrected to the polygon result and retained as aliases for audit/search."
    )

    catalogue_path.write_text(json.dumps(enriched, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({"records": len(enriched), "municipalitySpatialJoin": report["municipalitySpatialJoin"],
                      "recordsWithMunicipality": report["recordsWithMunicipality"],
                      "recordsWithoutMunicipality": report["recordsWithoutMunicipality"]}, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
