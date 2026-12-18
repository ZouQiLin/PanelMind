"""Attempt to fetch publicly accessible unauthenticated .edz packages into 元器件库/EDZ原厂包/."""

from pathlib import Path
import json
import re
import zipfile
import io
import requests

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "元器件库" / "EDZ原厂包"
OUT.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36"
}

PUBLIC_PROBES = [
    {
        "brand": "PhoenixContact",
        "name": "EPLAN P8 File Generator",
        "url": "https://www.phoenixcontact.com/en-be/products/eplan-p8-file-generator",
    },
    {
        "brand": "Siemens",
        "name": "SIOS CAx Portal",
        "url": "https://mall.industry.siemens.com/mall/en/WW/Catalog/Products/10045690",
    },
    {
        "brand": "Weidmuller",
        "name": "Weidmuller EPLAN Catalog",
        "url": "https://catalog.weidmueller.com/",
    },
    {
        "brand": "WAGO",
        "name": "WAGO Digital Engineering",
        "url": "https://www.wago.com/global/d/eplan",
    },
    {
        "brand": "Schneider",
        "name": "Schneider Electric EPLAN",
        "url": "https://www.se.com/ww/en/work/support/eplan/",
    },
]


def is_valid_edz(raw: bytes) -> bool:
    try:
        with zipfile.ZipFile(io.BytesIO(raw)) as zf:
            names = zf.namelist()
            return any(re.search(r"\.(edz|ema|xml|stp|step)$", n, re.I) for n in names)
    except Exception:
        return False


def main():
    report = {"downloaded": [], "blocked_or_portal_only": []}
    for p in PUBLIC_PROBES:
        brand_dir = OUT / p["brand"]
        brand_dir.mkdir(exist_ok=True)
        try:
            r = requests.get(p["url"], headers=HEADERS, timeout=12, allow_redirects=True)
            ctype = (r.headers.get("content-type") or "").lower()
            text_head = r.text[:2000].lower() if "text" in ctype or "html" in ctype else ""

            if ("zip" in ctype or "octet-stream" in ctype) and is_valid_edz(r.content):
                target = brand_dir / f"{p['brand']}_sample.edz"
                target.write_bytes(r.content)
                report["downloaded"].append({"brand": p["brand"], "file": str(target.relative_to(ROOT)), "bytes": len(r.content)})
                continue

            # Look for any direct .edz links on public page (strictly unauthenticated)
            edz_links = re.findall(r'https?://[^\s"\'<>]+\.edz\b', r.text, re.I) if text_head else []
            fetched_any = False
            for link in edz_links[:5]:
                try:
                    dl = requests.get(link, headers=HEADERS, timeout=12)
                    if dl.ok and is_valid_edz(dl.content):
                        fname = re.sub(r"[^\w.-]", "_", link.split("/")[-1])
                        target = brand_dir / fname
                        target.write_bytes(dl.content)
                        report["downloaded"].append({"brand": p["brand"], "file": str(target.relative_to(ROOT)), "url": link})
                        fetched_any = True
                except Exception:
                    pass

            if not fetched_any:
                reason = f"HTTP {r.status_code}"
                if r.status_code in (401, 403) or "captcha" in text_head or "cloudflare" in text_head or "access denied" in text_head:
                    reason = f"受厂商访问限制/反爬或登录门禁拦截 ({r.status_code})"
                elif "login" in text_head or "sign in" in text_head or "eplan" in text_head:
                    reason = f"网页门户需交互选择订货号或登录 EPLAN ID ({r.status_code})"
                report["blocked_or_portal_only"].append({
                    "brand": p["brand"],
                    "portal": p["name"],
                    "url": p["url"],
                    "reason": reason,
                })
        except Exception as exc:
            report["blocked_or_portal_only"].append({
                "brand": p["brand"],
                "portal": p["name"],
                "url": p["url"],
                "reason": str(exc),
            })

    (OUT / "fetch_report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
