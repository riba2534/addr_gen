#!/usr/bin/env python3
"""Build per-state address files from GeoNames and TIGER/Line edges.

Each output file is a list of {zip, cities, streets}. House-number ranges are
not copied. Streets beyond --max-streets are sampled evenly so a large county
does not make the file huge. The default state for the site is still OR.
"""

import argparse
import json
import struct
import time
import urllib.error
import urllib.request
import zipfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from io import BytesIO
from pathlib import Path

STATES = {
    "AL": "Alabama",
    "AK": "Alaska",
    "AZ": "Arizona",
    "AR": "Arkansas",
    "CA": "California",
    "CO": "Colorado",
    "CT": "Connecticut",
    "DE": "Delaware",
    "DC": "District of Columbia",
    "FL": "Florida",
    "GA": "Georgia",
    "HI": "Hawaii",
    "ID": "Idaho",
    "IL": "Illinois",
    "IN": "Indiana",
    "IA": "Iowa",
    "KS": "Kansas",
    "KY": "Kentucky",
    "LA": "Louisiana",
    "ME": "Maine",
    "MD": "Maryland",
    "MA": "Massachusetts",
    "MI": "Michigan",
    "MN": "Minnesota",
    "MS": "Mississippi",
    "MO": "Missouri",
    "MT": "Montana",
    "NE": "Nebraska",
    "NV": "Nevada",
    "NH": "New Hampshire",
    "NJ": "New Jersey",
    "NM": "New Mexico",
    "NY": "New York",
    "NC": "North Carolina",
    "ND": "North Dakota",
    "OH": "Ohio",
    "OK": "Oklahoma",
    "OR": "Oregon",
    "PA": "Pennsylvania",
    "RI": "Rhode Island",
    "SC": "South Carolina",
    "SD": "South Dakota",
    "TN": "Tennessee",
    "TX": "Texas",
    "UT": "Utah",
    "VT": "Vermont",
    "VA": "Virginia",
    "WA": "Washington",
    "WV": "West Virginia",
    "WI": "Wisconsin",
    "WY": "Wyoming",
}

EDGE_URL = "https://www2.census.gov/geo/tiger/TIGER2026/EDGES/tl_2026_{fips}_edges.zip"


def load_geonames(path: Path):
    cities = defaultdict(lambda: defaultdict(set))
    zip_states = defaultdict(set)
    with zipfile.ZipFile(path) as zf:
        raw = zf.read("US.txt")
    for line in raw.decode("utf-8").splitlines():
        if not line:
            continue
        parts = line.split("\t")
        if len(parts) < 5:
            continue
        state, postal, place = parts[4], parts[1].strip(), parts[2].strip()
        if state not in STATES or len(postal) != 5 or not postal.isdigit() or not place:
            continue
        cities[state][postal].add(place)
        zip_states[postal].add(state)
    return cities, zip_states


def counties(path: Path):
    rows = []
    for line in path.read_text().splitlines()[1:]:
        if not line.strip():
            continue
        state, statefp, countyfp = line.split("|")[:3]
        if state in STATES and not (state == "CT" and statefp == "09" and len(countyfp) == 3 and int(countyfp) < 100):
            rows.append((state, f"{statefp}{countyfp}"))
    # Connecticut retired its counties. TIGER 2026 uses planning regions.
    for countyfp in ("110", "120", "130", "140", "150", "160", "170", "180", "190"):
        rows.append(("CT", f"09{countyfp}"))
    return rows


def dbf_streets(blob: bytes):
    nrec = struct.unpack_from("<I", blob, 4)[0]
    hlen = struct.unpack_from("<H", blob, 8)[0]
    rlen = struct.unpack_from("<H", blob, 10)[0]
    fields = []
    pos = 32
    while blob[pos] != 0x0D:
        name = blob[pos : pos + 11].split(b"\x00", 1)[0].decode("ascii")
        fields.append((name, blob[pos + 16]))
        pos += 32
    indexes = {name: i for i, (name, _) in enumerate(fields)}
    needed = ("ROADFLG", "FULLNAME", "ZIPL", "ZIPR")
    if any(name not in indexes for name in needed):
        return []
    found = []
    off = hlen
    for _ in range(nrec):
        rec = blob[off : off + rlen]
        off += rlen
        if not rec or rec[:1] == b"*":
            continue
        start = 1
        values = []
        for _, length in fields:
            values.append(rec[start : start + length].decode("latin1").strip())
            start += length
        if values[indexes["ROADFLG"]] != "Y":
            continue
        name = " ".join(values[indexes["FULLNAME"]].split())
        if len(name) < 2:
            continue
        for side in (values[indexes["ZIPL"]], values[indexes["ZIPR"]]):
            if len(side) == 5 and side.isdigit():
                found.append((side, name))
    return found


def download_edges(fips: str, cache: Path) -> bytes | None:
    cached = cache / f"tl_2026_{fips}_edges.zip"
    legacy = Path("/tmp/addr-tiger") / cached.name
    for path in (cached, legacy):
        if path.exists() and path.stat().st_size > 1000:
            return path.read_bytes()
    url = EDGE_URL.format(fips=fips)
    request = urllib.request.Request(url, headers={"User-Agent": "addr-gen-build"})
    last_error = None
    for attempt in range(4):
        try:
            with urllib.request.urlopen(request, timeout=180) as response:
                if response.status == 404:
                    return None
                return response.read()
        except urllib.error.HTTPError as error:
            if error.code == 404:
                return None
            last_error = error
        except Exception as error:
            last_error = error
        time.sleep(1.5 * (attempt + 1))
    print(f"fail {fips} {last_error}", flush=True)
    return None


def county_streets(state: str, fips: str, cache: Path):
    parsed_path = cache / f"{fips}.tsv"
    if parsed_path.exists():
        pairs = []
        for line in parsed_path.read_text(encoding="utf-8").splitlines():
            postal, _, name = line.partition("\t")
            if postal and name:
                pairs.append((postal, name))
        return state, fips, pairs, "cached"
    try:
        blob = download_edges(fips, cache)
    except Exception as error:
        print(f"fail {fips} {error}", flush=True)
        return state, fips, [], "failed"
    if blob is None or not blob.startswith(b"PK"):
        return state, fips, [], "missing"
    try:
        with zipfile.ZipFile(BytesIO(blob)) as zf:
            name = next(item for item in zf.namelist() if item.lower().endswith(".dbf"))
            streets = dbf_streets(zf.read(name))
    except zipfile.BadZipFile:
        print(f"badzip {fips}", flush=True)
        return state, fips, [], "failed"
    parsed_path.write_text(
        "".join(f"{postal}\t{name}\n" for postal, name in streets),
        encoding="utf-8",
    )
    return state, fips, streets, "ok"


def thin(names: set[str], limit: int) -> list[str]:
    ordered = sorted(names)
    if len(ordered) <= limit:
        return ordered
    step = len(ordered) / limit
    return [ordered[int(i * step)] for i in range(limit)]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--geonames", type=Path, required=True)
    parser.add_argument("--counties", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--cache", type=Path, default=Path("/tmp/addr-tiger-cache"))
    parser.add_argument("--workers", type=int, default=8)
    parser.add_argument("--max-streets", type=int, default=48)
    args = parser.parse_args()

    cities, zip_states = load_geonames(args.geonames)
    rows = counties(args.counties)
    print(f"geonames_states={len(cities)} counties={len(rows)}", flush=True)
    args.cache.mkdir(parents=True, exist_ok=True)
    streets = defaultdict(lambda: defaultdict(set))
    missing = 0
    failed = 0
    done = 0
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futures = [pool.submit(county_streets, state, fips, args.cache) for state, fips in rows]
        for future in as_completed(futures):
            try:
                state, fips, pairs, status = future.result()
            except Exception as error:
                failed += 1
                print(f"fail county {error}", flush=True)
                continue
            done += 1
            if status == "missing":
                missing += 1
            elif status == "failed":
                failed += 1
            else:
                for postal, name in pairs:
                    for owner in zip_states.get(postal, ()):
                        streets[owner][postal].add(name)
            if done % 50 == 0 or done == len(rows):
                print(f"counties {done}/{len(rows)} missing={missing}", flush=True)
    args.out.mkdir(parents=True, exist_ok=True)
    index = []
    total_places = 0
    total_bytes = 0
    for code in sorted(STATES):
        places = []
        for postal in sorted(cities[code]):
            names = streets[code].get(postal)
            if not names:
                continue
            places.append(
                {
                    "zip": postal,
                    "cities": sorted(cities[code][postal]),
                    "streets": thin(names, args.max_streets),
                }
            )
        if not places:
            print(f"skip {code}: no streets", flush=True)
            continue
        text = json.dumps(places, ensure_ascii=False, separators=(",", ":")) + "\n"
        path = args.out / f"{code.lower()}.json"
        path.write_text(text, encoding="utf-8")
        total_places += len(places)
        total_bytes += path.stat().st_size
        index.append({"code": code, "name": STATES[code]})
        print(f"{code} places={len(places)} bytes={path.stat().st_size}", flush=True)
    (args.out / "index.json").write_text(
        json.dumps(index, ensure_ascii=False, separators=(",", ":")) + "\n",
        encoding="utf-8",
    )
    print(
        f"done states={len(index)} places={total_places} bytes={total_bytes} missing_counties={missing} failed={failed}",
        flush=True,
    )


if __name__ == "__main__":
    main()
