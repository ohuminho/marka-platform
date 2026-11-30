#!/usr/bin/env python3
"""Build a reviewed-candidate Angola Mobility catalogue from an OSM GeoJSON export."""
from __future__ import annotations

import argparse
import json
import re
import sys
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from shapely.geometry import Point, shape

PROVINCES = {
    "cabinda": "Cabinda",
    "zaire": "Zaire",
    "uige": "Uíge",
    "bengo": "Bengo",
    "luanda": "Luanda",
    "icolo e bengo": "Icolo e Bengo",
    "cuanza norte": "Cuanza-Norte",
    "cuanza sul": "Cuanza-Sul",
    "malanje": "Malanje",
    "lunda norte": "Lunda-Norte",
    "lunda sul": "Lunda-Sul",
    "moxico": "Moxico",
    "bie": "Bié",
    "huambo": "Huambo",
    "benguela": "Benguela",
    "namibe": "Namibe",
    "huila": "Huíla",
    "cunene": "Cunene",
    "cubango": "Cubango",
    "moxico leste": "Moxico Leste",
    "cuando": "Cuando",
}

PLACE_CATEGORIES = {
    "city": "CITY",
    "town": "TOWN",
    "village": "VILLAGE",
    "hamlet": "VILLAGE",
    "isolated_dwelling": "VILLAGE",
    "suburb": "NEIGHBOURHOOD",
    "neighbourhood": "NEIGHBOURHOOD",
    "quarter": "NEIGHBOURHOOD",
}
AMENITY_CATEGORIES = {
    "hospital": "HOSPITAL",
    "clinic": "CLINIC",
    "doctors": "CLINIC",
    "pharmacy": "PHARMACY",
    "school": "SCHOOL",
    "university": "SCHOOL",
    "college": "SCHOOL",
    "bank": "BANK",
    "atm": "ATM",
    "police": "POLICE_STATION",
    "fire_station": "EMERGENCY_SERVICE",
    "post_office": "POST_OFFICE",
    "bus_station": "TRANSPORT_HUB",
    "marketplace": "MARKET",
    "fuel": "FUEL_STATION",
    "restaurant": "RESTAURANT",
    "cafe": "CAFE",
}
OTHER_CATEGORIES = {
    ("shop", "mall"): "SHOPPING_CENTRE",
    ("shop", "supermarket"): "SUPERMARKET",
    ("tourism", "hotel"): "HOTEL",
    ("tourism", "attraction"): "ATTRACTION",
    ("aeroway", "aerodrome"): "AERODROME",
    ("railway", "station"): "RAILWAY_STATION",
}
ALIAS_TAGS = ("name", "name:pt", "alt_name", "short_name", "loc_name", "official_name", "old_name", "name:en", "name:fr")
STABLE_PROVINCES = set(PROVINCES.values()) - {"Luanda", "Moxico", "Cuando", "Cubango", "Icolo e Bengo", "Moxico Leste"}
NEW_PROVINCES = {"Cuando", "Cubango", "Icolo e Bengo", "Moxico Leste"}
SPLIT_PROVINCE_FAMILIES = (
    {"Luanda", "Icolo e Bengo"},
    {"Moxico", "Moxico Leste"},
    {"Cuando", "Cubango"},
)


def normalize(value: str) -> str:
    import unicodedata
    value = unicodedata.normalize("NFD", value)
    value = "".join(ch for ch in value if unicodedata.category(ch) != "Mn")
    return re.sub(r"\s+", " ", re.sub(r"[^a-z0-9 ]", " ", value.lower())).strip()


def canonical_province(value: Any) -> str | None:
    if not isinstance(value, str):
        return None
    normalized = re.sub(r"\s+", " ", normalize(value)).strip()
    normalized = re.sub(r"^(?:provincia|province)(?:\s+(?:de|of))?\s+", "", normalized)
    normalized = re.sub(r"\s+(?:provincia|province)$", "", normalized)
    return PROVINCES.get(normalized) or ("Icolo e Bengo" if normalized == "icolo bengo" else None)


def build_municipality_index(administrative_units: dict[str, Any]):
    index: dict[str, list[tuple[str, str]]] = {}
    for province_item in administrative_units.get("provinces", []):
        province = canonical_province(province_item.get("name"))
        if not province:
            continue
        for municipality in province_item.get("municipalities", []):
            if isinstance(municipality, str) and municipality.strip():
                index.setdefault(normalize(municipality), []).append((province, municipality.strip()))
    return index


def canonical_municipality(value: Any, province: str | None, index):
    if not isinstance(value, str):
        return None
    for candidate in re.split(r"[;,|]", value):
        key = normalize(candidate).strip()
        if not key:
            continue
        matches = index.get(key, [])
        if province:
            matches = [item for item in matches if item[0] == province]
        elif len(matches) != 1:
            continue
        if len(matches) == 1:
            return matches[0]
    return None


def feature_category(tags: dict[str, Any]) -> str | None:
    place = str(tags.get("place", "")).lower()
    if place in PLACE_CATEGORIES:
        return PLACE_CATEGORIES[place]
    amenity = str(tags.get("amenity", "")).lower()
    if amenity in AMENITY_CATEGORIES:
        return AMENITY_CATEGORIES[amenity]
    for (key, value), category in OTHER_CATEGORIES.items():
        if str(tags.get(key, "")).lower() == value:
            return category
    return None


def feature_point(feature: dict[str, Any]):
    geometry_data = feature.get("geometry")
    if not geometry_data:
        return None
    try:
        geometry = shape(geometry_data)
    except Exception:
        return None
    if geometry.is_empty:
        return None
    if geometry.geom_type == "Point":
        return geometry
    if geometry.geom_type in ("Polygon", "MultiPolygon"):
        return geometry.representative_point()
    return None


def prepare_province_boundaries(admin_feature_collection: dict[str, Any] | None):
    by_name: dict[str, list[Any]] = {}
    for feature in (admin_feature_collection or {}).get("features", []):
        properties = feature.get("properties") or {}
        tags = {key: value for key, value in properties.items() if not str(key).startswith("@")}
        if tags.get("boundary") != "administrative" or str(tags.get("admin_level", "")) != "4":
            continue
        province = canonical_province(tags.get("name:pt") or tags.get("name"))
        geometry_data = feature.get("geometry")
        if not province or not geometry_data:
            continue
        try:
            geometry = shape(geometry_data)
        except Exception:
            continue
        if geometry.is_empty or geometry.geom_type not in ("Polygon", "MultiPolygon"):
            continue
        by_name.setdefault(province, []).append(geometry)

    names = set(by_name)
    complete = set(PROVINCES.values()).issubset(names)
    allowed = set(PROVINCES.values()) if complete else set(STABLE_PROVINCES)
    if not complete:
        for family in SPLIT_PROVINCE_FAMILIES:
            if family.issubset(names):
                allowed.update(family)
    boundaries = [(name, geometry) for name, geometries in by_name.items() if name in allowed for geometry in geometries]
    return boundaries, sorted(names), complete, allowed


def province_for_point(point, boundaries) -> str | None:
    matches = {name for name, geometry in boundaries if geometry.covers(point)}
    return next(iter(matches)) if len(matches) == 1 else None


def build_catalog(
    feature_collection: dict[str, Any],
    boundary_data: dict[str, Any],
    curated: list[dict[str, Any]],
    snapshot_timestamp: str,
    admin_feature_collection: dict[str, Any] | None = None,
    administrative_units: dict[str, Any] | None = None,
) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    boundary = shape(boundary_data)
    province_boundaries, province_boundary_names, current_provinces_complete, allowed_provinces = prepare_province_boundaries(admin_feature_collection)
    municipality_index = build_municipality_index(administrative_units or {})
    records: list[dict[str, Any]] = []
    source_refs: set[str] = set()
    keys: set[tuple[str, str]] = set()

    def add_record(record: dict[str, Any], curated_record: bool = False) -> bool:
        name = record.get("name")
        if not isinstance(name, str) or not name.strip():
            return False
        normalized_name = normalize(name).strip()
        if not normalized_name:
            return False
        municipality = record.get("municipality") or ""
        dedupe_key = (normalized_name, normalize(str(municipality)).strip())
        source_ref = record.get("sourceRef")
        if not isinstance(source_ref, str) or not re.fullmatch(r"osm:(node|way|relation)/\d+", source_ref):
            return False
        if source_ref in source_refs or dedupe_key in keys:
            return False
        aliases: list[str] = []
        seen_aliases: set[str] = set()
        for alias in [*(record.get("aliases") or []), record.get("municipality"), record.get("province")]:
            if not isinstance(alias, str):
                continue
            normalized_alias = normalize(alias).strip()
            if normalized_alias and normalized_alias != normalized_name and normalized_alias not in seen_aliases:
                aliases.append(normalized_alias)
                seen_aliases.add(normalized_alias)
            if len(aliases) >= 20:
                break

        item = {
            "name": name.strip(),
            "aliases": aliases,
            "countryCode": "AO",
            "province": record.get("province"),
            "municipality": record.get("municipality"),
            "category": record.get("category") or "PLACE",
            "latitude": float(record["latitude"]),
            "longitude": float(record["longitude"]),
            "source": "OPENSTREETMAP",
            "sourceRef": source_ref,
            "verifiedAt": record.get("verifiedAt") or snapshot_timestamp,
        }
        records.append(item)
        source_refs.add(source_ref)
        keys.add(dedupe_key)
        return True

    # Keep manually curated entries as the first-choice version of an OSM object.
    for item in curated:
        add_record(item, curated_record=True)

    source_features = feature_collection.get("features", [])
    inside_count = 0
    rejected_outside = 0
    rejected_unusable = 0
    for feature in source_features:
        properties = feature.get("properties") or {}
        tags = {key: value for key, value in properties.items() if not str(key).startswith("@")}
        category = feature_category(tags)
        if not category:
            continue
        point = feature_point(feature)
        if point is None:
            rejected_unusable += 1
            continue
        if not boundary.covers(point):
            rejected_outside += 1
            continue
        inside_count += 1

        object_type = properties.get("@type")
        object_id = properties.get("@id")
        if object_type not in ("node", "way", "relation") or object_id is None:
            rejected_unusable += 1
            continue
        name = tags.get("name:pt") or tags.get("name") or tags.get("official_name")
        if not isinstance(name, str) or not name.strip():
            rejected_unusable += 1
            continue
        aliases: list[str] = []
        for key in ALIAS_TAGS:
            raw = tags.get(key)
            if isinstance(raw, str):
                aliases.extend(part.strip() for part in raw.split(";") if part.strip())
        aliases = list(dict.fromkeys(alias for alias in aliases if normalize(alias).strip() != normalize(name).strip()))[:20]

        explicit_province = canonical_province(tags.get("addr:province"))
        if explicit_province and (
            explicit_province in STABLE_PROVINCES
            or explicit_province in NEW_PROVINCES
            or current_provinces_complete
        ):
            province = explicit_province
        else:
            province = province_for_point(point, province_boundaries)

        municipality = None
        municipality_value = tags.get("addr:municipality")
        municipality_match = canonical_municipality(municipality_value, province, municipality_index)
        if municipality_match is None and province:
            municipality_match = canonical_municipality(tags.get("addr:city"), province, municipality_index)
        if municipality_match is None and province:
            municipality_match = canonical_municipality(tags.get("is_in:county"), province, municipality_index)
        if municipality_match is None and province is None and isinstance(municipality_value, str):
            municipality_match = canonical_municipality(municipality_value, None, municipality_index)
        if municipality_match:
            province, municipality = municipality_match

        add_record({
            "name": name.strip()[:180],
            "aliases": aliases,
            "province": province,
            "municipality": municipality,
            "category": category,
            "latitude": point.y,
            "longitude": point.x,
            "sourceRef": f"osm:{object_type}/{object_id}",
            "verifiedAt": snapshot_timestamp,
        })

    records.sort(key=lambda item: (
        item.get("province") is None,
        item.get("municipality") is None,
        item["category"],
        normalize(item["name"]),
    ))
    counts_by_category = dict(sorted(Counter(item["category"] for item in records).items()))
    counts_by_province = dict(sorted(Counter(item["province"] or "UNASSIGNED" for item in records).items()))
    report = {
        "countryCode": "AO",
        "source": "Geofabrik Angola OpenStreetMap extract",
        "snapshotTimestamp": snapshot_timestamp,
        "sourceFeatureCount": len(source_features),
        "eligibleFeaturesInsideAngola": inside_count,
        "rejectedOutsideAngola": rejected_outside,
        "rejectedUnusableGeometryOrMetadata": rejected_unusable,
        "finalRecordCount": len(records),
        "recordsByCategory": counts_by_category,
        "recordsByProvince": counts_by_province,
        "adminBoundaryFeatureCount": len((admin_feature_collection or {}).get("features", [])),
        "provinceBoundaryNames": province_boundary_names,
        "currentProvinceBoundariesComplete": current_provinces_complete,
        "provinceAssignmentMode": "ALL_21_BOUNDARIES" if current_provinces_complete else "STABLE_15_PLUS_COMPLETE_SPLIT_FAMILIES",
        "municipalityReferenceCount": sum(len(item.get("municipalities", [])) for item in (administrative_units or {}).get("provinces", [])),
        "recordsWithMunicipality": sum(1 for item in records if item.get("municipality")),
        "recordsWithoutProvince": sum(1 for item in records if not item.get("province")),
        "recordsWithoutMunicipality": sum(1 for item in records if not item.get("municipality")),
        "limitations": [
            "Province assignment uses stable admin-level-4 boundaries and split-province boundary pairs only when both sides of the 2025 split are present; the incomplete Luanda/Icolo e Bengo pair is not inferred.",
            "Municipality is assigned only when explicit OSM address/in-area tags match the 326-name legal reference list; unmatched municipality values remain null.",
            "Coordinates are OSM map features, not field-surveyed pickup entrances.",
            "The national polygon is a generalized cartographic filter, not a legal cadastral boundary.",
            "This is a candidate catalogue. It is not automatically imported into the production database.",
        ],
    }
    return records, report


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--geojson", required=True)
    parser.add_argument("--boundary", required=True)
    parser.add_argument("--curated", required=True)
    parser.add_argument("--admin-geojson", required=True)
    parser.add_argument("--administrative-units", required=True)
    parser.add_argument("--snapshot-timestamp", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--report", required=True)
    parser.add_argument("--max-snapshot-age-days", type=int, default=30)
    args = parser.parse_args()

    timestamp = args.snapshot_timestamp
    try:
        parsed = datetime.fromisoformat(timestamp.replace("Z", "+00:00"))
        if parsed.tzinfo is None:
            raise ValueError("timestamp must include timezone")
    except ValueError as error:
        raise SystemExit(f"Invalid source snapshot timestamp: {error}")

    snapshot_age_days = (datetime.now(timezone.utc) - parsed.astimezone(timezone.utc)).total_seconds() / 86400
    if snapshot_age_days < -0.05:
        raise SystemExit("OSM source snapshot timestamp is unexpectedly in the future.")
    if snapshot_age_days > args.max_snapshot_age_days:
        raise SystemExit(
            f"OSM source snapshot is {snapshot_age_days:.1f} days old; "
            f"refusing to publish a candidate catalogue older than {args.max_snapshot_age_days} days."
        )

    with open(args.geojson, encoding="utf-8") as stream:
        features = json.load(stream)
    with open(args.boundary, encoding="utf-8") as stream:
        boundary = json.load(stream)
    with open(args.curated, encoding="utf-8") as stream:
        curated = json.load(stream)
    with open(args.admin_geojson, encoding="utf-8") as stream:
        admin_features = json.load(stream)
    with open(args.administrative_units, encoding="utf-8") as stream:
        administrative_units = json.load(stream)
    provinces = administrative_units.get("provinces", [])
    municipality_total = sum(len(item.get("municipalities", [])) for item in provinces)
    if len(provinces) != 21 or municipality_total != 326:
        raise SystemExit(f"Invalid official administrative reference: {len(provinces)} provinces / {municipality_total} municipalities.")

    records, report = build_catalog(features, boundary, curated, timestamp, admin_features, administrative_units)
    report["snapshotAgeDays"] = round(max(snapshot_age_days, 0), 2)
    report["maximumAllowedSnapshotAgeDays"] = args.max_snapshot_age_days
    if len(records) < len(curated):
        raise SystemExit("Generated catalogue unexpectedly lost curated records.")
    if len(records) > 50_000:
        raise SystemExit(f"Refusing to write unusually large catalogue ({len(records)} records).")

    output = Path(args.output)
    report_path = Path(args.report)
    output.parent.mkdir(parents=True, exist_ok=True)
    report_path.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    size_mb = output.stat().st_size / (1024 * 1024)
    if size_mb > 15:
        output.unlink(missing_ok=True)
        report_path.unlink(missing_ok=True)
        raise SystemExit(f"Refusing to commit catalogue larger than 15 MB ({size_mb:.1f} MB).")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
