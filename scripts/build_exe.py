import os
import sys
import shutil
import zipfile
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RELEASE_DIR = ROOT / "release"
BUILD_DIR = ROOT / "build" / "pyi"
ICON_PATH = ROOT / "scripts" / "panelmind.ico"
VERSION = os.environ.get("PANELMIND_VERSION", "3.1.0").lstrip("v")


def generate_icon(out_path: Path):
    from PIL import Image, ImageDraw

    size = 256
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Outer teal industrial rounded square
    d.rounded_rectangle((12, 12, 244, 244), radius=46, fill=(13, 148, 136, 255))
    # Cabinet body
    d.rounded_rectangle((46, 36, 210, 220), radius=12, fill=(241, 245, 249, 255), outline=(15, 23, 42, 255), width=6)
    # Inner mounting plate
    d.rectangle((62, 52, 194, 204), fill=(226, 232, 240, 255), outline=(148, 163, 184, 255), width=3)
    # Two DIN rails + PLC / breakers
    d.rectangle((70, 74, 186, 86), fill=(180, 152, 92, 255))
    d.rectangle((70, 138, 186, 150), fill=(180, 152, 92, 255))
    # PLC block & breakers
    d.rounded_rectangle((74, 58, 122, 102), radius=4, fill=(39, 49, 54, 255))
    d.rectangle((128, 62, 150, 98), fill=(248, 250, 252, 255), outline=(51, 65, 85, 255), width=2)
    d.rectangle((154, 62, 176, 98), fill=(248, 250, 252, 255), outline=(51, 65, 85, 255), width=2)
    # Bottom relays & blue terminals
    for x in (74, 96, 118):
        d.rectangle((x, 124, x + 18, 164), fill=(255, 255, 255, 255), outline=(71, 85, 105, 255), width=2)
    for x in (142, 156, 170):
        d.rectangle((x, 130, x + 11, 160), fill=(37, 99, 235, 255))
    # Bottom copper PE/N bar
    d.rectangle((74, 180, 182, 192), fill=(217, 119, 6, 255))
    # Accent lightning / signal path
    d.line((98, 104, 98, 115, 148, 115, 148, 128), fill=(13, 148, 136, 255), width=5)

    img.save(str(out_path), format="ICO", sizes=[(256, 256), (128, 128), (64, 64), (48, 48), (32, 32), (16, 16)])
    print("Generated icon:", out_path)


def ensure_dist():
    if "--skip-frontend" in sys.argv and (ROOT / "dist" / "index.html").is_file():
        print("Using existing dist/")
        return
    print("Building frontend dist/ via npm run build...")
    subprocess.run("npm run build", cwd=str(ROOT), shell=True, check=True)


def run_pyinstaller():
    RELEASE_DIR.mkdir(parents=True, exist_ok=True)
    BUILD_DIR.mkdir(parents=True, exist_ok=True)
    target_dir = RELEASE_DIR / "PanelMind"
    if target_dir.exists():
        shutil.rmtree(target_dir, ignore_errors=True)

    cmd = [
        sys.executable,
        "-m",
        "PyInstaller",
        "--noconfirm",
        "--clean",
        "--onedir",
        "--windowed",
        "--name",
        "PanelMind",
        "--icon",
        str(ICON_PATH),
        "--distpath",
        str(RELEASE_DIR),
        "--workpath",
        str(BUILD_DIR),
        "--specpath",
        str(BUILD_DIR),
        "--paths",
        str(ROOT / "scripts"),
    ]
    if (ROOT / ".packages").is_dir():
        cmd += ["--paths", str(ROOT / ".packages")]

    sep = ";" if os.name == "nt" else ":"
    for src, dst in [
        ("dist", "dist"),
        ("library", "library"),
        ("元器件库", "元器件库"),
        ("scripts/catalog.py", "."),
        ("README.md", "."),
        ("LICENSE", "."),
    ]:
        if (ROOT / src).exists():
            cmd += ["--add-data", f"{ROOT / src}{sep}{dst}"]

    for mod in [
        "catalog",
        "py7zr",
        "bcj",
        "inflate64",
        "pyppmd",
        "multivolumefile",
        "Cryptodome",
        "texttable",
        "brotli",
        "http.server",
    ]:
        cmd += ["--hidden-import", mod]

    for pkg in ("py7zr", "Cryptodome", "bcj", "inflate64", "pyppmd", "multivolumefile"):
        try:
            __import__(pkg)
            cmd += ["--collect-all", pkg]
        except Exception:
            pass

    cmd.append(str(ROOT / "panelmind.py"))
    print("Running PyInstaller...")
    subprocess.run(cmd, cwd=str(ROOT), check=True)
    exe_path = target_dir / "PanelMind.exe"
    if not exe_path.is_file():
        raise RuntimeError(f"Expected EXE not found at {exe_path}")
    print("Built EXE:", exe_path, f"({exe_path.stat().st_size / (1024*1024):.1f} MB)")
    return target_dir


def make_portable_zip(app_dir: Path):
    zip_path = RELEASE_DIR / "PanelMind-Windows-x64-Portable.zip"
    if zip_path.exists():
        zip_path.unlink()
    print("Packing portable ZIP:", zip_path)
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for fp in sorted(app_dir.rglob("*")):
            if fp.is_file():
                zf.write(fp, arcname=f"PanelMind/{fp.relative_to(app_dir).as_posix()}")
    print("Portable ZIP ready:", zip_path, f"({zip_path.stat().st_size / (1024*1024):.1f} MB)")
    return zip_path


def find_iscc():
    candidates = [
        shutil.which("iscc"),
        shutil.which("ISCC"),
        r"C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
        r"C:\Program Files\Inno Setup 6\ISCC.exe",
    ]
    for c in candidates:
        if c and Path(c).is_file():
            return c
    return None


def make_installer():
    iscc = find_iscc()
    iss = ROOT / "scripts" / "PanelMind.iss"
    if not iscc or not iss.is_file():
        print("Inno Setup (ISCC.exe) not installed locally; skipping Setup EXE (CI builds it automatically).")
        return None
    print("Compiling Inno Setup installer via:", iscc)
    subprocess.run([iscc, f"/DAppVersion={VERSION}", str(iss)], cwd=str(ROOT), check=True)
    setup_exe = RELEASE_DIR / "PanelMind-Setup-x64.exe"
    print("Setup Installer ready:", setup_exe, f"({setup_exe.stat().st_size / (1024*1024):.1f} MB)")
    return setup_exe


if __name__ == "__main__":
    ensure_dist()
    generate_icon(ICON_PATH)
    app_dir = run_pyinstaller()
    make_portable_zip(app_dir)
    make_installer()
