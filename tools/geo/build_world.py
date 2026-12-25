"""
Yönetim panelindeki dönen dünya için küçük ülke haritası üretir: frontend/assets/geo/world.json

Kaynak: Natural Earth (kamu malı, https://www.naturalearthdata.com). Kullanım:
  python tools/geo/build_world.py ne_110m_admin_0_countries.json ne_50m_admin_0_countries.json
110m dosyasından sınırlar, 50m dosyasından ülke noktaları alınır (küçük ülkeler 110m'de yok).
"""
import json
import sys
from pathlib import Path


def code_of(feature):
    code = feature["properties"]["ISO_A2_EH"]
    return code if len(code) == 2 else None


def rings(geometry):
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    for polygon in polygons:                    # yalnızca dış sınır; göl gibi delikler atılır
        yield [round(v, 1) for point in polygon[0] for v in point[:2]]


def main(coarse, fine):
    shapes = [{"c": code_of(f), "r": list(rings(f["geometry"]))}
              for f in json.loads(Path(coarse).read_text(encoding="utf-8"))["features"]]
    points = {}
    for feature in json.loads(Path(fine).read_text(encoding="utf-8"))["features"]:
        p, code = feature["properties"], code_of(feature)
        if code and code not in points:
            points[code] = [round(p["LABEL_X"], 1), round(p["LABEL_Y"], 1)]
    out = Path(__file__).resolve().parents[2] / "frontend/assets/geo/world.json"
    out.write_text(json.dumps({"shapes": shapes, "points": points}, separators=(",", ":")), encoding="utf-8")
    print(len(shapes), len(points), out.stat().st_size)


main(*sys.argv[1:])
