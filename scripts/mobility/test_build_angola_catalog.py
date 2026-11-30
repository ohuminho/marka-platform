import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from build_angola_catalog import build_catalog, canonical_province

boundary = {
    "type": "Polygon",
    "coordinates": [[
        [12.0, -9.5], [14.0, -9.5], [14.0, -8.0],
        [12.0, -8.0], [12.0, -9.5],
    ]],
}
features = {
    "type": "FeatureCollection",
    "features": [
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [13.2, -8.8]},
            "properties": {
                "@type": "node", "@id": 123, "place": "city",
                "name": "Cidade de Teste", "alt_name": "Teste City",
                "addr:province": "Cunene", "addr:municipality": "Ombadja",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [15.0, -8.8]},
            "properties": {
                "@type": "node", "@id": 124, "amenity": "hospital",
                "name": "Hospital Fora",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Polygon", "coordinates": [[
                [13.0, -9.0], [13.1, -9.0], [13.1, -8.9],
                [13.0, -8.9], [13.0, -9.0],
            ]]},
            "properties": {
                "@type": "way", "@id": 125, "amenity": "school",
                "name:pt": "Escola Exemplo",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [13.18, -8.81]},
            "properties": {
                "@type": "node", "@id": 129, "amenity": "pharmacy",
                "name": "Farmácia sem município compatível", "addr:municipality": "Ombadja",
            },
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [13.15, -8.82]},
            "properties": {"@type": "node", "@id": 127, "place": "neighbourhood", "name": "1.º de Maio"},
        },
        {
            "type": "Feature",
            "geometry": {"type": "Point", "coordinates": [13.16, -8.82]},
            "properties": {"@type": "node", "@id": 128, "place": "neighbourhood", "name": "1 de Maio"},
        },
        {
            "type": "Feature",
            "geometry": {"type": "LineString", "coordinates": [[13.0, -8.8], [13.1, -8.8]]},
            "properties": {
                "@type": "way", "@id": 126, "amenity": "clinic",
                "name": "Linha Não é POI",
            },
        },
    ],
}
curated = [{
    "name": "Luanda",
    "aliases": ["Cidade de Luanda"],
    "countryCode": "AO",
    "province": "Luanda",
    "municipality": None,
    "category": "CITY",
    "latitude": -8.82727,
    "longitude": 13.24395,
    "source": "OPENSTREETMAP",
    "sourceRef": "osm:node/27564941",
    "verifiedAt": "2026-11-30T08:00:00Z",
}]
administrative_units = {"provinces": [
    {"name": "Cunene", "municipalities": ["Ombadja", "Cuanhama"]},
    {"name": "Huambo", "municipalities": ["Huambo"]},
]}
admin_features = {"type": "FeatureCollection", "features": [{
    "type": "Feature",
    "geometry": boundary,
    "properties": {"boundary": "administrative", "admin_level": "4", "name": "Huambo"},
}]}
records, report = build_catalog(features, boundary, curated, "2026-11-30T00:00:00Z", admin_features, administrative_units)
assert len(records) == 5, records
assert any(item["sourceRef"] == "osm:node/27564941" for item in records)
city = next(item for item in records if item["sourceRef"] == "osm:node/123")
assert city["province"] == "Cunene"
assert city["municipality"] == "Ombadja"
assert "teste city" in city["aliases"]
assert "ombadja" in city["aliases"]
assert "cunene" in city["aliases"]
school = next(item for item in records if item["category"] == "SCHOOL")
assert school["province"] == "Huambo"
assert "huambo" in school["aliases"]
pharmacy = next(item for item in records if item["name"] == "Farmácia sem município compatível")
assert pharmacy["province"] == "Huambo"
assert pharmacy["municipality"] is None
assert canonical_province("Icolo-Bengo") == "Icolo e Bengo"
assert canonical_province("Província de Icolo e Bengo") == "Icolo e Bengo"
assert canonical_province("Icolo e Bengo Province") == "Icolo e Bengo"
assert any(item["category"] == "SCHOOL" for item in records)
assert report["rejectedOutsideAngola"] == 1
assert report["rejectedUnusableGeometryOrMetadata"] == 1
assert report["finalRecordCount"] == 5
assert sum(1 for item in records if item["name"] in ("1.º de Maio", "1 de Maio")) == 1
assert len(PROVINCE_NAMES := [
    "Cabinda", "Zaire", "Uíge", "Bengo", "Luanda", "Icolo e Bengo",
    "Cuanza-Norte", "Cuanza-Sul", "Malanje", "Lunda-Norte", "Lunda-Sul",
    "Moxico", "Bié", "Huambo", "Benguela", "Namibe", "Huíla",
    "Cunene", "Cubango", "Moxico Leste", "Cuando",
]) == 21
print("Angola catalogue builder tests passed.")
