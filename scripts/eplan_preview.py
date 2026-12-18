"""Build an offline EPLAN PDF navigator. Requires PyMuPDF. No electrical inference."""
import argparse
import base64
import json
from pathlib import Path

import pymupdf as fitz


def index(doc):
    pages = [dict(title="", tags=[], links=[]) for _ in doc]
    section = ""
    for depth, label, number in doc.get_toc():
        if depth == 1:
            section = label.strip().lower()
        elif 1 <= number <= len(pages):
            page = pages[number - 1]
            if section in ("页列表", "頁列表", "page list"):
                page["title"] = label
            elif section in ("设备列表", "設備列表", "device tag list"):
                page["tags"].append(label)
    for src, page in zip(doc, pages):
        page["text"] = src.get_text()
        w, h = src.rect.width, src.rect.height
        for link in src.get_links():
            target = link.get("page", -1)
            if link["kind"] != fitz.LINK_GOTO or not 0 <= target < len(doc) or target == src.number:
                continue
            r = link["from"] & src.rect
            if not r.is_empty:
                page["links"].append([target, *[round(v * 100, 4) for v in
                    (r.x0/w, r.y0/h, r.width/w, r.height/h)]])
    return pages


def build(source, output):
    with fitz.open(source) as doc:
        pages = index(doc)
        if not pages:
            raise ValueError("Empty PDF")
        for src, page in zip(doc, pages):
            scale = min(4, 3000 / max(src.rect))
            png = src.get_pixmap(matrix=fitz.Matrix(scale, scale), alpha=False).tobytes("png")
            page["image"] = base64.b64encode(png).decode("ascii")
    template = Path(__file__).with_suffix(".html").read_text(encoding="utf-8-sig")
    data = json.dumps([source.name, pages], ensure_ascii=False).replace("<", "\\u003c")
    output.mkdir(parents=True, exist_ok=True)
    dest = output / (source.stem + "-原图导航.html")
    with dest.open("x", encoding="utf-8") as f:
        f.write(template.replace("__DRAWINGS__", data))
    print(dest, len(pages), sum(len(p["links"]) for p in pages))


if __name__ == "__main__":
    cli = argparse.ArgumentParser()
    cli.add_argument("pdf", type=Path)
    cli.add_argument("directory", type=Path)
    args = cli.parse_args()
    build(args.pdf, args.directory)
