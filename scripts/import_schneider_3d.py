import hashlib
import itertools
import json
import re
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC_DIR = ROOT / "原始资料" / "03_三维模型" / "施耐德"
PUB_ASSETS = ROOT / "public" / "assets"
DIST_ASSETS = ROOT / "dist" / "assets"
CATALOG_META = ROOT / "scripts" / "schneider_3d_manifest.json"
CUSTOM_PACK_PATH = ROOT / "元器件库" / "自定义补充" / "SE_OFFICIAL_3D_PACK.json"

MESHES = {
    "IOF": ("cad20e9db49bdab", [13.05, 86.3, 73.08]),
    "MCB_1P": ("cad198e48a80c09", [17.7, 90.4, 74.98]),
    "MCB_2P": ("cadbd0e50db2e54", [35.4, 90.4, 74.98]),
    "MCB_3P": ("cad44722b761803", [53.1, 95.39, 73.68]),
    "NSX250": ("cad04b3f401aff1", [104.7, 161.24, 122.56]),
    "LC1D_S": ("cada47be564887e", [44.8, 84.8, 91.85]),
    "LC1D_M": ("cad47c98d3f5150", [54.8, 121.22, 116.98]),
    "LC1D_L": ("cad58d655d9dce3", [84.5, 127.0, 124.64]),
    "LADN": ("cad30c7efc13441", [43.9, 47.0, 40.5]),
    "LRD_S": ("cadfbdf8f62d1b0", [44.81, 65.04, 70.52]),
    "LRD_M": ("cad9cf1e1dbf991", [54.8, 76.56, 111.21]),
    "RXM_RELAY": ("cadbd2cff8a1ba6", [21.0, 45.65, 27.3]),
    "RXZE1M2C": ("cad007dd59e1298", [22.0, 75.1, 30.65]),
    "ATV610_S": ("cad8f55b570a9fc", [171.01, 359.8, 229.5]),
    "ATV610_L": ("cad5dd30abe0ff9", [226.01, 671.97, 268.0]),
    "GV2ME": ("cad6ff2e9fbd118", [44.5, 89.0, 77.75]),
    "GV3P": ("cad4197bbaed0db", [54.8, 132.3, 136.23]),
    "ATS22": ("cadfe15cf73be58", [131.75, 265.0, 249.4]),
    "XB2_BTN": ("cadc7a32a10bf2a", [30.4, 39.8, 54.15]),
    "XB2_ESTOP": ("cadb63e065daec7", [39.99, 40.0, 69.52]),
    "XB2_LAMP": ("cad98ac2b2c67a0", [29.5, 29.5, 52.75]),
    "TM221": ("cad41db30a90729", [110.0, 106.2, 75.9]),
    "TM241": ("cadd7dafcac9cb1", [150.27, 95.0, 102.1]),
}

BAD_3D_IDS = {"RXM2LB2BD", "RXM2LB2P7", "SCH.RXM2AB2BD"}


def bake_mesh_axes(mesh_id, axes):
    """Physically bake an axis permutation into quantized mesh vertices so runtime uses axes='012'."""
    js_path = PUB_ASSETS / f"{mesh_id}.js"
    if not js_path.is_file():
        return
    node_code = """
const fs=require('fs'), p=process.argv[1], axes=process.argv[2];
const txt=fs.readFileSync(p,'utf8').replace(/^export default\\s+/,'');
const [vb64, ib64]=JSON.parse(txt);
const u16=new Uint16Array(Buffer.from(vb64,'base64').buffer);
const out=new Uint16Array(u16.length);
const rx=axes.endsWith('R')?-1:1;
const rz=(['021','102','210'].includes(axes.slice(0,3))!==axes.endsWith('R'))?-1:1;
for(let i=0;i<u16.length;i+=3){
  const v=[u16[i],u16[i+1],u16[i+2]];
  let nx=v[+axes[0]], ny=v[+axes[1]], nz=v[+axes[2]];
  if(rx<0) nx=65535-nx;
  if(rz<0) nz=65535-nz;
  out[i]=nx; out[i+1]=ny; out[i+2]=nz;
}
fs.writeFileSync(p, 'export default '+JSON.stringify([Buffer.from(out.buffer).toString('base64'), ib64]));
"""
    subprocess.run(["node", "-e", node_code, str(js_path), axes], check=True)
    (DIST_ASSETS / f"{mesh_id}.js").write_bytes(js_path.read_bytes())


def best_axes(dims, w, h, d):
    if not dims or len(dims) != 3:
        return "012"
    target = [float(w), float(h), float(d) if float(d) > 0 else max(10.0, min(float(w), float(h)))]
    axes = min(
        itertools.permutations(range(3)),
        key=lambda a: sum(abs(dims[a[i]] - target[i]) / max(1.0, target[i]) for i in range(3)),
    )
    return "".join(map(str, axes)) + ("R" if axes != (0, 1, 2) else "")


def convert_all_steps():
    PUB_ASSETS.mkdir(parents=True, exist_ok=True)
    DIST_ASSETS.mkdir(parents=True, exist_ok=True)

    seen_hashes = set()
    records = []
    with tempfile.TemporaryDirectory(prefix="pm_se3d_") as tmp:
        tmp_dir = Path(tmp)
        for fp in sorted(SRC_DIR.iterdir()):
            if not fp.is_file():
                continue
            ext = fp.suffix.lower()
            if ext not in (".zip", ".stp", ".step", ".igs", ".iges"):
                continue
            raw_archive = fp.read_bytes()
            ahash = hashlib.sha256(raw_archive).hexdigest()
            if ahash in seen_hashes:
                continue
            seen_hashes.add(ahash)

            stp_name = fp.name
            if ext == ".zip":
                with zipfile.ZipFile(fp) as zf:
                    cands = [n for n in zf.namelist() if n.lower().endswith((".stp", ".step", ".igs", ".iges"))]
                    if not cands:
                        continue
                    stp_name = Path(cands[0]).name
                    stp_bytes = zf.read(cands[0])
            else:
                stp_bytes = raw_archive

            bhash = hashlib.sha256(stp_bytes).hexdigest()
            if any(r["stp_sha256"] == bhash for r in records):
                continue

            mesh_id = "cad" + hashlib.sha1(stp_bytes).hexdigest()[:12]
            in_path = tmp_dir / f"{mesh_id}_{stp_name}"
            out_path = PUB_ASSETS / f"{mesh_id}.js"
            in_path.write_bytes(stp_bytes)

            proc = subprocess.run(
                ["node", str(ROOT / "scripts" / "import_3d.cjs"), str(in_path), str(out_path)],
                cwd=str(ROOT),
                capture_output=True,
                text=True,
                timeout=120,
                check=True,
            )
            meta = json.loads(proc.stdout.strip().splitlines()[-1])
            (DIST_ASSETS / f"{mesh_id}.js").write_bytes(out_path.read_bytes())
            txt = stp_bytes[:6000].decode("latin1", "ignore")
            fn = re.findall(r"FILE_NAME\s*\(\s*'([^']+)'", txt)
            rec = {
                "archive": fp.name,
                "stpName": stp_name,
                "stpHeaderName": fn[0] if fn else "",
                "stp_sha256": bhash,
                "mesh": mesh_id,
                "dims": meta["dims"],
                "triangles": meta["triangles"],
            }
            records.append(rec)

    CATALOG_META.write_text(json.dumps(records, ensure_ascii=False, indent=2) + "\n", encoding="utf8")
    print(f"Converted {len(records)} unique 3D STEP models -> {CATALOG_META}")
    return records


def match_schneider_mesh(rec):
    brand = str(rec.get("brand") or "")
    if "施耐德" not in brand and "schneider" not in brand.lower():
        return None
    m = str(rec.get("model") or "").upper()
    w = float(rec.get("w") or 0)
    h = float(rec.get("h") or 0)
    d = float(rec.get("d") or 0)
    cat = str(rec.get("cat") or "")

    # Skip intentionally blacklisted old IDs tested in engineering.test.js
    if rec.get("id") in BAD_3D_IDS or rec.get("mesh"):
        return None

    if "A9A26904" in m or "IOF" in m:
        return MESHES["IOF"]
    if "LADN" in m:
        return MESHES["LADN"]
    if re.match(r"^(A9F|IC65N)", m) or (cat == "断路器" and w in (18, 36, 54)):
        if w <= 22:
            return MESHES["MCB_1P"]
        if 30 <= w <= 42:
            return MESHES["MCB_2P"]
        if 50 <= w <= 62:
            return MESHES["MCB_3P"]
    if re.match(r"^NSX", m):
        return MESHES["NSX250"]
    if re.match(r"^LC1[DEN]", m):
        if w >= 80:
            return MESHES["LC1D_L"]
        if w >= 52 or re.search(r"LC1D(40|50|65)", m):
            return MESHES["LC1D_M"]
        return MESHES["LC1D_S"]
    if re.match(r"^LR[DN]", m):
        if w >= 52 or re.match(r"^LRD3", m):
            return MESHES["LRD_M"]
        return MESHES["LRD_S"]
    if "RXZE1M2C" in m:
        return MESHES["RXZE1M2C"]
    if re.match(r"^RXM", m):
        if "+" in m:
            return MESHES["RXZE1M2C"]
        return MESHES["RXM_RELAY"]
    if re.match(r"^GV2", m):
        return MESHES["GV2ME"]
    if re.match(r"^GV3", m):
        return MESHES["GV3P"]
    if re.match(r"^ATV610D(30|37|45)", m):
        return MESHES["ATV610_L"]
    if re.match(r"^ATV610D(11|15|18|22)", m):
        return MESHES["ATV610_S"]
    if re.match(r"^ATS22", m):
        return MESHES["ATS22"]
    if re.match(r"^XB2BS", m):
        return MESHES["XB2_ESTOP"]
    if re.match(r"^XB2BV|^XB2BVM", m):
        return MESHES["XB2_LAMP"]
    if re.match(r"^XB2B", m):
        return MESHES["XB2_BTN"]
    if "TM221" in m:
        return MESHES["TM221"]
    if "TM241" in m:
        return MESHES["TM241"]
    return None


def bind_catalog_meshes():
    # Bake 021R orientation directly into the 3 Y/Z-swapped STEP meshes so all run cleanly with axes="012"
    bake_mesh_axes("cad5dd30abe0ff9", "021R")
    bake_mesh_axes("cad98ac2b2c67a0", "021R")
    bake_mesh_axes("cadbd2cff8a1ba6", "021R")

    # Keep library/base.json unmodified (passes projection check) and write base.json 3D upgrades into library/extra.json
    base_rows = json.loads((ROOT / "library" / "base.json").read_text(encoding="utf8"))
    extra_path = ROOT / "library" / "extra.json"
    extra_rows = json.loads(extra_path.read_text(encoding="utf8")) if extra_path.is_file() else []
    extra_by_id = {r["id"]: r for r in extra_rows if isinstance(r, dict) and r.get("id")}

    base_upgraded = 0
    for rec in base_rows:
        if not isinstance(rec, dict) or not rec.get("id"):
            continue
        hit = match_schneider_mesh(rec)
        if not hit:
            continue
        mesh_id, cdims = hit
        merged = dict(extra_by_id.get(rec["id"], rec))
        merged["mesh"] = mesh_id
        merged["axes"] = best_axes(cdims, merged.get("w", 45), merged.get("h", 80), merged.get("d", 45))
        extra_by_id[rec["id"]] = merged
        base_upgraded += 1

    extra_upgraded = 0
    for rec in extra_by_id.values():
        hit = match_schneider_mesh(rec)
        if not hit:
            continue
        mesh_id, cdims = hit
        rec["mesh"] = mesh_id
        rec["axes"] = best_axes(cdims, rec.get("w", 45), rec.get("h", 80), rec.get("d", 45))
        extra_upgraded += 1

    extra_path.write_text(json.dumps(list(extra_by_id.values()), ensure_ascii=False, allow_nan=False) + "\n", encoding="utf8")
    print(f"Merged {base_upgraded} base overrides + {extra_upgraded} extra upgrades into library/extra.json")

    total_updated = base_upgraded + extra_upgraded
    comp_dir = ROOT / "元器件库"
    for cat_json in sorted(comp_dir.rglob("catalog.json")):
        rows = json.loads(cat_json.read_text(encoding="utf8"))
        changed = 0
        for rec in rows:
            if not isinstance(rec, dict):
                continue
            hit = match_schneider_mesh(rec)
            if not hit:
                continue
            mesh_id, cdims = hit
            rec["mesh"] = mesh_id
            rec["axes"] = best_axes(cdims, rec.get("w", 45), rec.get("h", 80), rec.get("d", 45))
            changed += 1
        if changed:
            cat_json.write_text(json.dumps(rows, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf8")
            total_updated += changed
            print(f"Updated {changed:3d} parts in {cat_json.relative_to(ROOT).as_posix()}")
    print("Total existing Schneider records upgraded with 3D mesh:", total_updated)
    return total_updated


def build_custom_pack():
    def part(pid, model, name, cat, series, dims_whd, mesh_key, pins):
        w, h, d = dims_whd
        mesh_id, cdims = MESHES[mesh_key]
        return {
            "id": pid,
            "brand": "施耐德",
            "seriesRaw": series,
            "model": model,
            "name": name,
            "cat": cat,
            "w": w,
            "h": h,
            "d": d,
            "mesh": mesh_id,
            "axes": best_axes(cdims, w, h, d),
            "pins": pins,
            "pinSource": "人工核定",
            "source": "施耐德官网 3D STEP",
        }

    nsx_pins = [
        ["1/L1", 18.0, 154.0, "上", 42.0],
        ["3/L2", 52.5, 154.0, "上", 42.0],
        ["5/L3", 87.0, 154.0, "上", 42.0],
        ["2/T1", 18.0, 7.0, "下", 42.0],
        ["4/T2", 52.5, 7.0, "下", 42.0],
        ["6/T3", 87.0, 7.0, "下", 42.0],
    ]
    tm221_pins = [
        ["L", 10.0, 99.0, "上", 38.0],
        ["N", 20.0, 99.0, "上", 38.0],
        ["PE", 30.0, 99.0, "上", 38.0],
        ["ETH", 16.0, 48.0, "下", 64.0],
    ] + [[f"I0.{i}", round(40.0 + i * 4.8, 1), 99.0, "上", 46.0] for i in range(14)] + [
        ["COM", 8.0, 6.0, "下", 46.0],
    ] + [[f"Q0.{i}", round(16.0 + i * 8.5, 1), 6.0, "下", 46.0] for i in range(10)]

    tm241_pins = [
        ["L", 10.0, 89.0, "上", 52.0],
        ["N", 20.0, 89.0, "上", 52.0],
        ["PE", 30.0, 89.0, "上", 52.0],
        ["ETH", 22.0, 44.0, "下", 85.0],
        ["SL1", 36.0, 44.0, "下", 85.0],
    ] + [[f"I0.{i}", round(42.0 + i * 7.2, 1), 89.0, "上", 62.0] for i in range(14)] + [
        ["COM", 10.0, 6.0, "下", 62.0],
    ] + [[f"Q0.{i}", round(20.0 + i * 11.5, 1), 6.0, "下", 62.0] for i in range(10)]

    gv2_pins = [
        ["1/L1", 8.0, 83.0, "上", 45.0],
        ["3/L2", 22.5, 83.0, "上", 45.0],
        ["5/L3", 37.0, 83.0, "上", 45.0],
        ["2/T1", 8.0, 6.0, "下", 45.0],
        ["4/T2", 22.5, 6.0, "下", 45.0],
        ["6/T3", 37.0, 6.0, "下", 45.0],
    ]
    gv3_pins = [
        ["1/L1", 10.0, 124.0, "上", 78.0],
        ["3/L2", 27.5, 124.0, "上", 78.0],
        ["5/L3", 45.0, 124.0, "上", 78.0],
        ["2/T1", 10.0, 8.0, "下", 78.0],
        ["4/T2", 27.5, 8.0, "下", 78.0],
        ["6/T3", 45.0, 8.0, "下", 78.0],
    ]
    ats22_pins = [
        ["1/L1", 24.0, 255.0, "上", 110.0],
        ["3/L2", 65.0, 255.0, "上", 110.0],
        ["5/L3", 106.0, 255.0, "上", 110.0],
        ["2/T1", 24.0, 10.0, "下", 110.0],
        ["4/T2", 65.0, 10.0, "下", 110.0],
        ["6/T3", 106.0, 10.0, "下", 110.0],
        ["CL1", 18.0, 120.0, "下", 180.0],
        ["CL2", 28.0, 120.0, "下", 180.0],
        ["LI1", 44.0, 120.0, "下", 180.0],
        ["LI2", 54.0, 120.0, "下", 180.0],
        ["+24V", 64.0, 120.0, "下", 180.0],
        ["COM", 74.0, 120.0, "下", 180.0],
    ]
    lc80_pins = [
        ["1/L1", 16.0, 119.0, "上", 70.0],
        ["3/L2", 42.5, 119.0, "上", 70.0],
        ["5/L3", 69.0, 119.0, "上", 70.0],
        ["2/T1", 16.0, 8.0, "下", 70.0],
        ["4/T2", 42.5, 8.0, "下", 70.0],
        ["6/T3", 69.0, 8.0, "下", 70.0],
        ["A1", 10.0, 106.0, "上", 96.0],
        ["A2", 75.0, 106.0, "上", 96.0],
        ["13", 28.0, 106.0, "上", 96.0],
        ["14", 28.0, 21.0, "下", 96.0],
        ["21", 57.0, 106.0, "上", 96.0],
        ["22", 57.0, 21.0, "下", 96.0],
    ]
    lrd3_pins = [
        ["1/L1", 10.0, 71.0, "上", 55.0],
        ["3/L2", 27.5, 71.0, "上", 55.0],
        ["5/L3", 45.0, 71.0, "上", 55.0],
        ["2/T1", 10.0, 6.0, "下", 55.0],
        ["4/T2", 27.5, 6.0, "下", 55.0],
        ["6/T3", 45.0, 6.0, "下", 55.0],
        ["95", 8.0, 16.0, "下", 95.0],
        ["96", 18.0, 16.0, "下", 95.0],
        ["97", 36.0, 16.0, "下", 95.0],
        ["98", 46.0, 16.0, "下", 95.0],
    ]

    items = [
        part("SE.C25F3TM250", "NSX250F (C25F3TM250)", "施耐德 ComPacT NSX250F 3P 250A 塑壳断路器", "断路器", "ComPacT NSX", [105.0, 161.2, 122.6], "NSX250", nsx_pins),
        part("SE.C10F3TM100", "NSX100F (C10F3TM100)", "施耐德 ComPacT NSX100F 3P 100A 塑壳断路器", "断路器", "ComPacT NSX", [105.0, 161.2, 122.6], "NSX250", nsx_pins),
        part("SE.TM221CE24R", "TM221CE24R", "施耐德 Modicon M221 24点PLC控制器 (以太网)", "PLC", "Modicon M221", [110.0, 106.2, 75.9], "TM221", tm221_pins),
        part("SE.TM241CE24R", "TM241CE24R", "施耐德 Modicon M241 24点高性能PLC控制器", "PLC", "Modicon M241", [150.3, 95.0, 102.1], "TM241", tm241_pins),
        part("SE.GV2ME14", "GV2ME14", "施耐德 TeSys GV2 电机保护断路器 (6-10A)", "断路器", "TeSys GV2", [44.5, 89.0, 77.8], "GV2ME", gv2_pins),
        part("SE.GV3P40", "GV3P40", "施耐德 TeSys GV3 电机保护断路器 (30-40A)", "断路器", "TeSys GV3", [54.8, 132.3, 136.2], "GV3P", gv3_pins),
        part("SE.ATS22D47Q", "ATS22D47Q", "施耐德 Altistart 22 软启动器 (22kW/47A 旁路)", "软启动器", "Altistart 22", [131.8, 265.0, 249.4], "ATS22", ats22_pins),
        part("SE.A9A26904", "A9A26904", "施耐德 Acti9 iOF 状态辅助触点模块", "附件", "Acti9", [13.0, 86.3, 73.1], "IOF", [["11", 6.5, 80.0, "上", 45.0], ["12", 4.0, 6.0, "下", 45.0], ["14", 9.0, 6.0, "下", 45.0]]),
        part("SE.LADN22C", "LADN22C", "施耐德 TeSys D 顶装辅助触点块 (2NO+2NC)", "附件", "TeSys D", [43.9, 47.0, 40.5], "LADN", [
            ["53", 6.0, 42.0, "上", 26.0], ["61", 16.0, 42.0, "上", 26.0], ["71", 27.0, 42.0, "上", 26.0], ["83", 38.0, 42.0, "上", 26.0],
            ["54", 6.0, 5.0, "下", 26.0], ["62", 16.0, 5.0, "下", 26.0], ["72", 27.0, 5.0, "下", 26.0], ["84", 38.0, 5.0, "下", 26.0],
        ]),
        part("SE.LC1D80M7C", "LC1D80M7C", "施耐德 TeSys D 80A 交流接触器 (220VAC)", "接触器", "TeSys D", [84.5, 127.0, 124.6], "LC1D_L", lc80_pins),
        part("SE.LRD340", "LRD340", "施耐德 TeSys LRD3 中壳架热过载继电器 (30-40A)", "热继电器", "TeSys LRD", [54.8, 76.6, 111.2], "LRD_M", lrd3_pins),
    ]
    CUSTOM_PACK_PATH.parent.mkdir(parents=True, exist_ok=True)
    CUSTOM_PACK_PATH.write_text(json.dumps(items, ensure_ascii=False, indent=2, allow_nan=False) + "\n", encoding="utf8")
    print(f"Wrote {len(items)} custom official Schneider 3D parts -> {CUSTOM_PACK_PATH.relative_to(ROOT).as_posix()}")


if __name__ == "__main__":
    if "--bind-only" not in sys.argv:
        convert_all_steps()
    bind_catalog_meshes()
    build_custom_pack()
