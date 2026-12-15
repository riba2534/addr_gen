#!/usr/bin/env python3
"""Build public/data/or.json from a GeoNames US.zip and TIGER EDGES zip files.

Streets come from Census TIGER/Line edges (road flag, non-empty name, ZIP).
City names come from GeoNames postal codes for Oregon. House numbers are not copied.
"""

import argparse
import json
import struct
import zipfile
from collections import defaultdict
from pathlib import Path


def geonames_or(us_zip: Path) -> dict[str, set[str]]:
    cities: dict[str, set[str]] = defaultdict(set)
    with zipfile.ZipFile(us_zip) as zf:
        raw = zf.read("US.txt")
    for line in raw.decode("utf-8").splitlines():
        if not line:
            continue
        parts = line.split("\t")
        if len(parts) < 5 or parts[4] != "OR":
            continue
        postal, place = parts[1].strip(), parts[2].strip()
        if len(postal) == 5 and postal.isdigit() and place:
            cities[postal].add(place)
    return cities


def dbf_records(blob: bytes):
    nrec = struct.unpack_from("<I", blob, 4)[0]
    hlen = struct.unpack_from("<H", blob, 8)[0]
    rlen = struct.unpack_from("<H", blob, 10)[0]
    fields = []
    pos = 32
    while blob[pos] != 0x0D:
        name = blob[pos : pos + 11].split(b"\x00", 1)[0].decode("ascii")
        length = blob[pos + 16]
        fields.append((name, length))
        pos += 32
    off = hlen
    for _ in range(nrec):
        rec = blob[off : off + rlen]
        off += rlen
        if not rec or rec[:1] == b"*":
            continue
        values = {}
        start = 1
        for name, length in fields:
            values[name] = rec[start : start + length].decode("latin1").strip()
            start += length
        yield values


def five_digit(value: str) -> str:
    return value if len(value) == 5 and value.isdigit() else ""


def streets_by_zip(tiger_dir: Path) -> dict[str, set[str]]:
    found: dict[str, set[str]] = defaultdict(set)
    zips = sorted(tiger_dir.glob("tl_*_edges.zip"))
    if not zips:
        raise SystemExit(f"no TIGER zips in {tiger_dir}")
    for path in zips:
        with zipfile.ZipFile(path) as zf:
            dbf_name = next(n for n in zf.namelist() if n.lower().endswith(".dbf"))
            blob = zf.read(dbf_name)
        for row in dbf_records(blob):
            if row.get("ROADFLG") != "Y":
                continue
            name = " ".join(row.get("FULLNAME", "").split())
            if len(name) < 2:
                continue
            for side in (row.get("ZIPL", ""), row.get("ZIPR", "")):
                postal = five_digit(side)
                if postal:
                    found[postal].add(name)
    return found


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--geonames", type=Path, required=True)
    parser.add_argument("--tiger", type=Path, required=True)
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()

    cities = geonames_or(args.geonames)
    streets = streets_by_zip(args.tiger)
    places = []
    for postal in sorted(set(cities) & set(streets)):
        places.append(
            {
                "zip": postal,
                "cities": sorted(cities[postal]),
                "streets": sorted(streets[postal]),
            }
        )
    args.out.parent.mkdir(parents=True, exist_ok=True)
    text = json.dumps(places, ensure_ascii=False, separators=(",", ":"))
    args.out.write_text(text + "\n", encoding="utf-8")
    street_n = sum(len(p["streets"]) for p in places)
    print(
        f"places={len(places)} geonames_or={len(cities)} "
        f"tiger_zips={len(streets)} street_rows={street_n} bytes={args.out.stat().st_size}"
    )


if __name__ == "__main__":
    main()
