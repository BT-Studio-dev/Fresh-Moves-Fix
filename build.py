#!/usr/bin/env python3
"""Build the resource pack zip: checks the pack files, then writes dist/<name>.zip.

Usage:
  python3 build.py              universal zip + one zip per supported Minecraft version
  python3 build.py 26.3 1.21.5  only the zips for these Minecraft versions
"""
import json
import struct
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
NAME = "Fresh-Moves-Fix"
INCLUDE = ["pack.mcmeta", "pack.png", "LICENSE", "INSTALL.txt", "assets"]


def fail(msg):
    print(f"ERROR: {msg}")
    sys.exit(1)


# The hat layer is where a player's skin glasses live. The 2nd-layer eyebrow
# variants should sit *behind* the hat plane to avoid overlap with glasses.
# right_brow5..8 and left_brow5..8 sat at -4.550, 0.05 in front of the
# hat at -4.500. Visual behavior still needs an in-game test.
HAT_PLANE = -4.5


def check_head_layers(path):
    """Fail if any eyebrow box sits at or in front of the hat layer plane."""
    data = json.loads(path.read_text(encoding="utf-8"))
    for model in data.get("models", []):
        if model.get("id") not in ("head", "headwear"):
            continue
        if model.get("id") == "headwear":
            for box in model.get("boxes", []):
                front = box["coordinates"][2] - (box.get("sizeAdd", 0) or 0)
                if abs(front - HAT_PLANE) > 0.001:
                    fail(f"{path.relative_to(ROOT)}: hat layer moved to {front}, must stay at {HAT_PLANE}")
            continue

        def walk(node, offset_z):
            translate = node.get("translate") or [0, 0, 0]
            z0 = offset_z + translate[2]
            name = node.get("id") or ""
            if "brow" in name.lower():
                for box in node.get("boxes", []):
                    front = box["coordinates"][2] + z0 - (box.get("sizeAdd", 0) or 0)
                    if front <= HAT_PLANE:
                        fail(
                            f"{path.relative_to(ROOT)}: {name} at {front:.3f} sits in front of "
                            f"the hat layer {HAT_PLANE} and may overlap skin glasses"
                        )
            for sub in node.get("submodels") or []:
                if isinstance(sub, dict):
                    walk(sub, z0)

        walk(model, 0)


def check():
    meta_path = ROOT / "pack.mcmeta"
    if not meta_path.is_file():
        fail("pack.mcmeta is missing")
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except ValueError as e:
        fail(f"pack.mcmeta is not valid JSON: {e}")
    if "pack_format" not in meta.get("pack", {}):
        fail("pack.mcmeta has no pack.pack_format")

    overlays = [e.get("directory") for e in meta.get("overlays", {}).get("entries", [])]
    for d in overlays:
        if not d or not (ROOT / d).is_dir():
            fail(f"overlay directory '{d}' listed in pack.mcmeta does not exist")

    icon = ROOT / "pack.png"
    if icon.is_file():
        head = icon.read_bytes()[:24]
        if head[:8] != b"\x89PNG\r\n\x1a\n":
            fail("pack.png is not a PNG file")
        w, h = struct.unpack(">II", head[16:24])
        if w != h:
            fail(f"pack.png must be square, it is {w}x{h}")

    folders = INCLUDE + overlays
    count = 0
    for folder in folders:
        base = ROOT / folder
        files = [base] if base.is_file() else base.rglob("*")
        for f in files:
            if f.suffix in (".jem", ".jpm", ".json", ".mcmeta"):
                try:
                    json.loads(f.read_text(encoding="utf-8"))
                except ValueError as e:
                    fail(f"{f.relative_to(ROOT)} is not valid JSON: {e}")
                if f.suffix == ".jem" and f.name.startswith("player"):
                    check_head_layers(f)
                count += 1
    print(f"Checked {count} JSON files, {len(overlays)} overlay(s)")
    return folders


# Resource pack format of each supported Minecraft version.
VERSIONS = {
    "1.20": 15,
    "1.20.1": 15,
    "1.20.2": 18,
    "1.20.3": 22,
    "1.20.4": 22,
    "1.20.5": 32,
    "1.20.6": 32,
    "1.21": 34,
    "1.21.1": 34,
    "1.21.2": 42,
    "1.21.3": 42,
    "1.21.4": 46,
    "1.21.5": 55,
    "1.21.6": 63,
    "1.21.7": 64,
    "1.21.8": 64,
    "1.21.9": 69,
    "1.21.10": 69,
    "1.21.11": 75,
    "26.1": 84,
    "26.1.1": 84,
    "26.1.2": 84,
    "26.2": 88,
    "26.3": 97,
}


def collect(folders):
    """Map of zip path -> file for the given top-level files/folders."""
    out = {}
    for folder in folders:
        base = ROOT / folder
        if not base.exists():
            continue
        files = [base] if base.is_file() else sorted(p for p in base.rglob("*") if p.is_file())
        for f in files:
            out[f.relative_to(ROOT).as_posix()] = f
    return out


def write_zip(name, entries):
    out_dir = ROOT / "dist"
    out_dir.mkdir(exist_ok=True)
    out = out_dir / name
    with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for arc, src in entries.items():
            if isinstance(src, Path):
                z.write(src, arc)
            else:
                z.writestr(arc, src)
    print(f"Wrote dist/{name} ({len(entries)} files, {out.stat().st_size // 1024} KB)")


def build_universal(folders):
    """One zip for every version; Minecraft picks the overlay folders itself."""
    write_zip(f"{NAME}.zip", collect(folders))


def build_version(mc):
    """A zip for one Minecraft version: matching overlays are merged into assets/."""
    fmt = VERSIONS[mc]
    meta = json.loads((ROOT / "pack.mcmeta").read_text(encoding="utf-8"))
    entries = collect(INCLUDE)
    for e in meta.get("overlays", {}).get("entries", []):
        lo, hi = e["formats"]
        if lo <= fmt <= hi:
            prefix = e["directory"] + "/"
            for arc, f in collect([e["directory"]]).items():
                entries[arc[len(prefix):]] = f
    pack = {"pack_format": fmt}
    if fmt >= 65:  # 1.21.9+ reads min_format / max_format
        pack["min_format"] = fmt
        pack["max_format"] = fmt
    pack["description"] = f"\u00a7a\u2611 With Animated Eyes \u00a7b\n\u2756 For Minecraft {mc}"
    entries["pack.mcmeta"] = json.dumps({"pack": pack}, indent=4, ensure_ascii=False) + "\n"
    write_zip(f"{NAME}-mc{mc}.zip", entries)


# ---- "Eyes only" variant: the eyes blink and move, the body keeps Minecraft's own movements ----
BODY_PARTS = {"head", "body", "right_arm", "left_arm", "right_leg", "left_leg",
              "headwear", "jacket", "right_sleeve", "left_sleeve", "right_pants", "left_pants", "cloak"}
SKIP_EYES_ONLY = ("player_cape.jem", "elytra.jem")  # these only make the cape and elytra follow the body animations


def eyes_only_jem(text):
    """Remove every animation line that moves a body part; keep variables and the eye parts."""
    model = json.loads(text)
    removed = 0
    for part in model.get("models", []):
        blocks = []
        for block in part.get("animations") or []:
            kept = {k: v for k, v in block.items() if k.split(".")[0] not in BODY_PARTS}
            removed += len(block) - len(kept)
            if kept:
                blocks.append(kept)
        if "animations" in part:
            part["animations"] = blocks
    if not removed:
        fail("eyes-only build: no body animation lines found to remove")
    return json.dumps(model, separators=(",", ":"), ensure_ascii=False), removed


def build_eyes_only(folders):
    entries = {}
    total = 0
    for arc, f in collect(folders).items():
        if arc.endswith(SKIP_EYES_ONLY):
            continue
        if arc.endswith(("player.jem", "player_slim.jem")):
            entries[arc], n = eyes_only_jem(f.read_text(encoding="utf-8"))
            total += n
        else:
            entries[arc] = f
    # This variant does not animate the body, so the normal pack's emote and
    # sit instructions are misleading. Keep the shared installation steps.
    install = (ROOT / "INSTALL.txt").read_text(encoding="utf-8")
    start = install.index("\nEMOTES\n")
    end = install.index("\nBased on Fresh Moves", start)
    entries["INSTALL.txt"] = (install[:start] + "\nEYES ONLY\n"
        "This pack keeps the normal Minecraft body movements. The wave, sit\n"
        "and other body emotes are not available. Use the normal pack for them.\n\n"
        "TALKING MOUTH (skins with a mouth from the website eye editor)\n"
        "Look forward and tap sneak twice quickly to toggle the talking mouth.\n"
        "It does not follow your real voice. Not tested in-game.\n" + install[end:])
    meta = json.loads((ROOT / "pack.mcmeta").read_text(encoding="utf-8"))
    meta["pack"]["description"] = "\u00a7a\u2611 Animated eyes only \u00a7b\n\u2756 No body animations"
    entries["pack.mcmeta"] = json.dumps(meta, indent=4, ensure_ascii=False) + "\n"
    print(f"Eyes only: removed {total} body animation lines")
    write_zip(f"{NAME}-Eyes-Only.zip", entries)


if __name__ == "__main__":
    wanted = sys.argv[1:]
    unknown = [v for v in wanted if v not in VERSIONS]
    if unknown:
        fail(f"unknown Minecraft version(s): {', '.join(unknown)}. Known: {', '.join(VERSIONS)}")
    folders = check()
    if not wanted:
        build_universal(folders)
        build_eyes_only(folders)
    for mc in wanted or VERSIONS:
        build_version(mc)
