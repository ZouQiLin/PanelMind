from pathlib import Path
import concurrent.futures as cf
import io
import json
import re
import threading
import time
import zipfile
from urllib.parse import urljoin

import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "原始资料" / "厂家CAD"
OUT.mkdir(parents=True, exist_ok=True)
LOG_PATH = OUT / "brand_extra.jsonl"

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
}

lock = threading.Lock()
done = {}


def get(url):
    r = requests.get(url, headers=HEADERS, timeout=(6, 20))
    r.raise_for_status()
    return r


def save(url, brand, pool):
    key = re.search(r"p_Archive_Name=([^&]+)", url)
    name = key[1] if key else url.split("/")[-1]
    if not re.fullmatch(r"[\w.-]+\.zip", name, re.I):
        raise ValueError(name)
    folder = OUT / brand
    folder.mkdir(exist_ok=True)
    path = folder / name
    with lock:
        if name in done:
            future = done[name]
        else:
            future = done[name] = pool.submit(download, url, path)
    return future.result()


def download(url, path):
    raw = path.read_bytes() if path.exists() else get(url).content
    z = zipfile.ZipFile(io.BytesIO(raw))
    files = [
        n
        for n in z.namelist()
        if re.search(r"\.(?:stp|step|dwg|dxf|igs|iges)$", n, re.I)
    ]
    if not files:
        raise ValueError("no CAD")
    if not path.exists():
        path.write_bytes(raw)
    return [str(path.relative_to(ROOT)), files, url]


def process(t, pool):
    brand, m = t
    info = dict(brand=brand, model=m, files=[])
    try:
        if brand == "施耐德":
            url = f"https://www.se.com/sg/en/product/{m}/"
            info["page"] = url
            r = get(url)
            text = r.content.decode("utf8", "replace").replace("&amp;", "&")
            urls = list(
                dict.fromkeys(
                    re.findall(
                        r"https://download\.se\.com/files\?p_Archive_Name=[\w.-]+\.zip&p_enDocType=CAD&p_Doc_Ref=[\w.-]+",
                        text,
                    )
                )
            )
            for u in urls[:2]:
                info["files"].append(save(u, brand, pool))
        elif brand == "明纬":
            series = m.rsplit("-", 1)[0] if re.search(r"-\d+$", m) else m
            url = f"https://www.meanwell.com/webapp/product/search.aspx?prod={series}"
            info["page"] = url
            r = get(url)
            text = r.content.decode("utf8", "replace").replace("&amp;", "&")
            urls = [
                urljoin(url, x)
                for x in re.findall(r'href="([^"]+\.zip)"', text, re.I)
                if "3d" in x.lower()
            ]
            for u in urls[:2]:
                if u.startswith("https://www.meanwell.com/"):
                    info["files"].append(save(u, brand, pool))
        if not info["files"]:
            info["error"] = "未发现公开 CAD 包"
    except Exception as e:
        info["error"] = str(e)[:120]
    with lock:
        with LOG_PATH.open("a", encoding="utf8") as f:
            f.write(json.dumps(info, ensure_ascii=False) + "\n")
    time.sleep(0.25)
    return info


if __name__ == "__main__":
    mw_models = [
        "EDR-75-24",
        "EDR-120-24",
        "EDR-150-24",
        "HDR-15-24",
        "HDR-30-24",
        "HDR-60-24",
        "HDR-100-24",
        "SDR-120-24",
        "SDR-240-24",
        "SDR-480-24",
        "MDR-20-24",
        "MDR-40-24",
        "MDR-60-24",
        "MDR-100-24",
    ]
    se_models = [
        "LC1D12BD",
        "LC1D18BD",
        "LC1D25BD",
        "LC1D32BD",
        "LC1D38BD",
        "ABL8RPS24050",
        "ABL8RPS24100",
        "XPSAF5130",
        "A9L40601",
        "RXZE2S108M",
        "RXZE2S114M",
        "XB2BA31C",
        "XB2BA42C",
        "XB2BS542C",
    ]
    queue = [("明纬", m) for m in mw_models] + [("施耐德", m) for m in se_models]
    existing = set()
    if LOG_PATH.exists():
        for line in LOG_PATH.read_text(encoding="utf8").splitlines():
            try:
                existing.add(json.loads(line)["model"])
            except Exception:
                pass
    queue = [x for x in queue if x[1] not in existing]
    print(f"Fetching {len(queue)} official CAD packages...")
    with cf.ThreadPoolExecutor(3) as pool, cf.ThreadPoolExecutor(4) as jobs:
        results = list(jobs.map(lambda item: process(item, pool), queue))
    ok = [r for r in results if r["files"]]
    fail = [r for r in results if not r["files"]]
    print(f"Done: {len(ok)} succeeded, {len(fail)} failed/unavailable.")
    for r in fail:
        print("  FAIL:", r["brand"], r["model"], "->", r.get("error"))
