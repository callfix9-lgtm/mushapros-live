#!/usr/bin/env bash
set -euo pipefail
out=assets/maps/zimbabwe
# Validate every expected static file; use the original prepared archive when installed.
if python3 -c 'import json,pathlib; p=pathlib.Path("assets/maps/zimbabwe"); m=json.loads((p/"manifest.json").read_text()); assert len(m["cells"])>500; assert all((p/(x+".json")).is_file() for x in m["cells"]); assert all((p/x).is_file() for x in ["major.json","places.json"])' 2>/dev/null; then
  echo "Using existing Zimbabwe road map assets"; exit 0
fi
python3 scripts/build-zimbabwe-map.py --self-test
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT
if [[ -f "${MUSHA_OSM_PBF:-zimbabwe-261207.osm.pbf}" ]]; then
  source="${MUSHA_OSM_PBF:-zimbabwe-261207.osm.pbf}"
else
  # Prefer the exact dated extract supplied by the owner, if Geofabrik still has it.
  source="$work/zimbabwe-261207.osm.pbf"
  if curl --fail --location --retry 1 --connect-timeout 20 --max-time 300 https://download.geofabrik.de/africa/zimbabwe-261207.osm.pbf --output "$source" && printf '%s  %s\n' '8998f96d13c2b8bba16ae06f3bb1425b865ca0e8622946b5d5f3d4bedd190093' "$source" | sha256sum -c -; then
    echo 'Using the exact owner-supplied Zimbabwe extract'
  else
    echo 'Dated extract unavailable or checksum differs; using latest Zimbabwe OSM data'
    source="$work/zimbabwe-latest.osm.pbf"
    curl --fail --location --retry 2 --connect-timeout 20 --max-time 300 https://download.geofabrik.de/africa/zimbabwe-latest.osm.pbf --output "$source"
  fi
fi
python3 -m venv "$work/venv"
"$work/venv/bin/python" -m pip install --disable-pip-version-check --only-binary=:all: "osmium==4.3.1"
"$work/venv/bin/python" scripts/build-zimbabwe-map.py --source "$source" --out "$out"
