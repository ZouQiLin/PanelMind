"""Batch importer for EPLAN .edz archives in D:\\Eplan部件库 into PanelMind library/extra.json."""

from pathlib import Path
from collections import Counter
import hashlib
import itertools
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import xml.etree.ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / ".packages"))
import py7zr  # noqa: E402

SRC_DIR = Path(r"D:\Eplan部件库")
LIB_DIR = ROOT / "library"
PUB_ASSETS = ROOT / "public" / "assets"
DIST_ASSETS = ROOT / "dist" / "assets"
LIB_DIR.mkdir(parents=True, exist_ok=True)
PUB_ASSETS.mkdir(parents=True, exist_ok=True)
DIST_ASSETS.mkdir(parents=True, exist_ok=True)

BREP_CACHE = {}  # sha1(brep_bytes) -> (mesh_id, dims)


def sha1_file(path: Path) -> str:
    h = hashlib.sha1()
    with path.open("rb") as f:
        while True:
            chunk = f.read(1 << 20)
            if not chunk:
                break
            h.update(chunk)
    return h.hexdigest()


def extract_archive(src: Path, dest: Path) -> list[Path]:
    sig = src.read_bytes()[:6]
    wanted_ext = (".part.xml", ".connectionpoints.xml", ".png", ".jpg", ".jpeg", ".ema")
    extracted = []

    if sig[:2] == b"PK":
        with zipfile.ZipFile(src) as zf:
            names = [
                n for n in zf.namelist()
                if not n.endswith("/") and n.lower().endswith(wanted_ext) and ".." not in Path(n).parts
            ]
            if len(names) > 20000:
                raise ValueError(f"Too many entries ({len(names)})")
            for n in names:
                zf.extract(n, dest)
                p = dest / n
                if p.is_file():
                    extracted.append(p)
        return extracted

    if sig[:2] == b"7z":
        with py7zr.SevenZipFile(src) as ar:
            all_names = ar.getnames()
            names = [
                n for n in all_names
                if n.lower().endswith(wanted_ext) and ".." not in Path(n).parts
            ]
            if len(names) > 20000:
                raise ValueError(f"Too many entries ({len(names)})")
            if names:
                ar.extract(path=dest, targets=names)
            for n in names:
                p = dest / n
                if p.is_file():
                    extracted.append(p)
        return extracted

    raise ValueError(f"Unknown archive signature: {sig.hex()}")


def convert_ema_brep(ema_path: Path):
    try:
        raw = ema_path.read_bytes()
        root = ET.fromstring(raw)
        bodies = [e.get("A2983", "") for e in root.iter("O229")]
        brep_bodies = [b for b in bodies if b.startswith("68;66;82;")]
        if not brep_bodies:
            return None
        body = max(brep_bodies, key=len)
        brep_bytes = bytes(int(n) % 256 for n in body.rstrip(";").split(";") if n)
        b_hash = hashlib.sha1(brep_bytes).hexdigest()
        if b_hash in BREP_CACHE:
            return BREP_CACHE[b_hash]

        mesh_id = "cad" + b_hash[:12]
        pub_js = PUB_ASSETS / f"{mesh_id}.js"
        dist_js = DIST_ASSETS / f"{mesh_id}.js"
        dims_file = PUB_ASSETS / f"{mesh_id}.js.dims"

        if pub_js.exists() and dims_file.exists():
            dims = json.loads(dims_file.read_text(encoding="utf8"))
            if not dist_js.exists():
                shutil.copy2(pub_js, dist_js)
            BREP_CACHE[b_hash] = (mesh_id, dims)
            return mesh_id, dims

        proc = subprocess.run(
            ["node", str(ROOT / "scripts" / "brep.cjs"), str(pub_js)],
            cwd=str(ROOT),
            input=brep_bytes,
            capture_output=True,
            timeout=30,
        )
        if proc.returncode != 0 or not pub_js.exists():
            return None
        shutil.copy2(pub_js, dist_js)
        out_txt = proc.stdout.decode("utf8", errors="ignore").replace("\n", " ")
        m = re.search(r"\[\s*([^\]]+)\]\s*\[\s*([^\]]+)\]", out_txt)
        dims = None
        if m:
            mins = [float(x) for x in m.group(1).split(",")]
            maxs = [float(x) for x in m.group(2).split(",")]
            dims = [round(abs(maxs[i] - mins[i]), 2) for i in range(3)]
            dims_file.write_text(json.dumps(dims), encoding="utf8")
        BREP_CACHE[b_hash] = (mesh_id, dims)
        return mesh_id, dims
    except Exception:
        return None


def best_axes(dims, w, h, d):
    if not dims or len(dims) != 3:
        return "012"
    target = [w, h, d if d > 0 else max(10.0, min(w, h))]
    axes = min(
        itertools.permutations(range(3)),
        key=lambda a: sum(abs(dims[a[i]] - target[i]) / max(1.0, target[i]) for i in range(3)),
    )
    return "".join(map(str, axes)) + ("R" if axes != (0, 1, 2) else "")


def parse_edz(src: Path, stats: dict):
    with tempfile.TemporaryDirectory(prefix="pm_edz_") as tmp:
        dest = Path(tmp)
        files = extract_archive(src, dest)
        pics = {}
        points = {}
        parts = []
        ema_map = {}  # lower stem -> Path (prefer _3d.ema)

        for p in files:
            low = p.name.lower()
            if low.endswith((".png", ".jpg", ".jpeg")):
                data = p.read_bytes()
                if not data.startswith((b"\x89PNG", b"\xff\xd8")):
                    continue
                hname = hashlib.sha256(data).hexdigest() + p.suffix.lower()
                out_pic = LIB_DIR / hname
                if not out_pic.exists():
                    out_pic.write_bytes(data)
                pics[low] = "/library/" + hname
                stats["pics_extracted"] += 1
            elif low.endswith(".ema"):
                stem = p.stem.lower()
                if stem not in ema_map or stem.endswith("_3d"):
                    ema_map[stem] = p
                if stem.endswith("_3d"):
                    ema_map[stem[:-3]] = p
            elif low.endswith((".part.xml", ".connectionpoints.xml")):
                try:
                    root = ET.fromstring(p.read_bytes())
                except Exception:
                    continue
                for t in root.iter("terminal"):
                    tname = t.get("P_PART_TERMINAL_NAME")
                    if not tname:
                        continue
                    pins = []
                    for tp in t.iter("terminalPosition"):
                        try:
                            lbl = ((tp.get("devicetag", "") + ":" + tp.get("name", "")).strip(":")) or str(len(pins) + 1)
                            pins.append([
                                lbl,
                                round(float(tp.get("xpos", 0)), 2),
                                round(float(tp.get("ypos", 0)), 2),
                                None,
                                round(float(tp.get("zpos", 0)), 2),
                            ])
                        except Exception:
                            pass
                    if pins:
                        points[tname] = pins
                parts.extend(root.iter("part"))

        result = []
        for part in parts:
            def field(k):
                return (part.get("P_ARTICLE_" + k, "") or "").strip()

            model = field("TYPENR") or field("ORDERNR") or field("PARTNR")
            if not model or not model.strip("0") or "聚尚潮人馆" in field("DESCR1"):
                continue
            desc = re.split(r"[;，,]", field("DESCR1").split("@")[-1])[0].strip("{} ")
            try:
                dims = [float(field(k) or 0) for k in ("WIDTH", "HEIGHT", "DEPTH")]
            except ValueError:
                continue
            if not (0 < dims[0] <= 5000 and 0 < dims[1] <= 5000 and 0 <= dims[2] <= 5000):
                continue

            pic = pics.get(Path(field("PICTUREFILE")).name.lower(), "") if field("PICTUREFILE") else ""
            pins = points.get(field("REF_TERMINAL_NAME") or field("PARTNR"), [])
            macro_name = Path(field("MACRO")).name if field("MACRO") else ""
            gmacro_name = Path(field("GRAPHICMACRO")).name if field("GRAPHICMACRO") else ""

            mesh_id = ""
            axes = ""
            for mref in (gmacro_name, macro_name):
                if not mref:
                    continue
                stem = Path(mref).stem.lower()
                ema_file = ema_map.get(stem + "_3d") or ema_map.get(stem)
                if ema_file:
                    conv = convert_ema_brep(ema_file)
                    if conv:
                        mesh_id, cad_dims = conv
                        axes = best_axes(cad_dims, dims[0], dims[1], dims[2])
                        stats["meshes_linked"] += 1
                        break

            # Clamp pin coordinates cleanly within [0..w, 0..h]
            w_mm, h_mm, d_mm = round(dims[0], 2), round(dims[1], 2), round(dims[2], 2)
            clean_pins = []
            for pn in pins:
                px = max(0.0, min(w_mm, pn[1]))
                py = max(0.0, min(h_mm, pn[2]))
                clean_pins.append([pn[0], round(px, 2), round(py, 2), pn[3], pn[4]])

            pid = field("PARTNR") or model
            rec = {
                "id": pid,
                "brand": field("MANUFACTURER"),
                "seriesRaw": field("PRODUCTSERIES"),
                "order": field("ORDERNR"),
                "macro": macro_name,
                "model": model,
                "name": desc or model,
                "w": w_mm,
                "h": h_mm,
                "d": d_mm,
                "pic": pic,
                "pins": clean_pins,
                "pinSource": "厂家宏" if clean_pins else "",
                "source": f"Eplan部件库/{src.name}",
                "libPath": f"Eplan部件库/{src.name}",
            }
            if mesh_id:
                rec["mesh"] = mesh_id
                rec["axes"] = axes or "012"
            result.append(rec)
        return result


def main():
    if not SRC_DIR.is_dir():
        print(f"Source directory not found: {SRC_DIR}")
        sys.exit(1)

    base_path = LIB_DIR / "base.json"
    extra_path = LIB_DIR / "extra.json"
    base_rows = json.loads(base_path.read_text(encoding="utf8")) if base_path.exists() else []
    extra_rows = json.loads(extra_path.read_text(encoding="utf8")) if extra_path.exists() else []

    base_by_id = {r["id"]: r for r in base_rows if isinstance(r, dict) and r.get("id")}
    extra_by_id = {r["id"]: r for r in extra_rows if isinstance(r, dict) and r.get("id")}

    all_edz = sorted(SRC_DIR.rglob("*.edz"))
    seen_sha = {}
    unique_edz = []
    for p in all_edz:
        h = sha1_file(p)
        if h not in seen_sha:
            seen_sha[h] = p
            unique_edz.append(p)

    stats = {
        "edz_total": len(all_edz),
        "edz_unique": len(unique_edz),
        "edz_ok": 0,
        "edz_failed": [],
        "parsed_parts": 0,
        "pics_extracted": 0,
        "meshes_linked": 0,
        "unique_brep_meshes": 0,
        "added_new": 0,
        "updated_existing": 0,
        "skipped_verified_base": 0,
    }

    for p in unique_edz:
        try:
            items = parse_edz(p, stats)
            stats["edz_ok"] += 1
            stats["parsed_parts"] += len(items)
            for item in items:
                rid = item["id"]
                base_rec = base_by_id.get(rid)
                if base_rec and base_rec.get("mesh") and base_rec.get("projection"):
                    stats["skipped_verified_base"] += 1
                    continue
                if rid not in extra_by_id:
                    extra_by_id[rid] = item
                    stats["added_new"] += 1
                else:
                    cur = extra_by_id[rid]
                    for k, v in item.items():
                        if v and (not cur.get(k) or k in ("source", "libPath")):
                            cur[k] = v
                    stats["updated_existing"] += 1
        except Exception as exc:
            stats["edz_failed"].append({"file": str(p), "error": str(exc)})

    stats["unique_brep_meshes"] = len(BREP_CACHE)
    out_list = list(extra_by_id.values())
    tmp_extra = LIB_DIR / "extra.tmp"
    tmp_extra.write_text(json.dumps(out_list, ensure_ascii=False, allow_nan=False), encoding="utf8")
    tmp_extra.replace(extra_path)

    brand_counts = Counter((r.get("brand") or "未标品牌") for r in out_list)
    stats["extra_total"] = len(out_list)
    stats["top_brands"] = brand_counts.most_common(20)
    print(json.dumps(stats, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
