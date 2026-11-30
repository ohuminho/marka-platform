import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from enrich_angola_municipalities import enrich_records, prepare_municipality_polygons

reference = {"provinces": [
    {"name": "Cunene", "municipalities": ["Ombadja", "Cuanhama"]},
    {"name": "Huambo", "municipalities": ["Huambo"]},
]}
def polygon(name, province, coords):
    return {"type": "Feature", "properties": {"Nome_Prov": province, "Nome_Munic": name},
            "geometry": {"type": "Polygon", "coordinates": [coords]}}

municipalities = {"type": "FeatureCollection", "features": [
    polygon("Ombadja (Sede)", "Cunene", [[12, -9], [13, -9], [13, -8], [12, -8], [12, -9]]),
    polygon("Cuanhama", "Cunene", [[13, -9], [14, -9], [14, -8], [13, -8], [13, -9]]),
    polygon("Huambo", "Huambo", [[14, -9], [15, -9], [15, -8], [14, -8], [14, -9]]),
]}
records = [
    {"name": "Hospital A", "longitude": 12.5, "latitude": -8.5, "province": "Cunene", "municipality": None, "aliases": []},
    {"name": "HOSPITAL A", "longitude": 12.6, "latitude": -8.6, "province": "Cunene", "municipality": None, "aliases": ["A branch alias"]},
    {"name": "Hospital B", "longitude": 14.5, "latitude": -8.5, "province": None, "municipality": None, "aliases": []},
    {"name": "Conflict", "longitude": 12.5, "latitude": -8.5, "province": "Huambo", "municipality": None, "aliases": []},
    {"name": "Boundary", "longitude": 13, "latitude": -8.5, "province": None, "municipality": None, "aliases": []},
    {"name": "Outside", "longitude": 16, "latitude": -8.5, "province": None, "municipality": None, "aliases": []},
]
enriched, stats = enrich_records(records, municipalities, reference, expected_count=3)
assert enriched[0]["municipality"] == "Ombadja"
assert enriched[0]["province"] == "Cunene"
assert "ombadja" in enriched[0]["aliases"]
assert "a branch alias" in enriched[0]["aliases"]
assert enriched[1]["municipality"] == "Huambo"
assert enriched[2]["municipality"] == "Ombadja"
assert enriched[2]["province"] == "Cunene"
assert "huambo" in enriched[2]["aliases"]
assert enriched[3]["municipality"] is None
assert enriched[4]["municipality"] is None
assert stats["assigned"] == 3
assert stats["duplicates_merged_for_database_uniqueness"] == 1
assert stats["administrative_conflicts_corrected"] == 1
assert stats["ambiguous_boundary_points"] == 1
assert stats["outside_municipal_polygons"] == 1

try:
    prepare_municipality_polygons({"type": "FeatureCollection", "features": municipalities["features"][:2]},
                                  {("cun ene", "ombadja"): ("Cunene", "Ombadja")}, expected_count=2)
except ValueError:
    pass
else:
    raise AssertionError("Incomplete municipality source should be rejected.")

print("Angola municipality spatial-join tests passed.")
