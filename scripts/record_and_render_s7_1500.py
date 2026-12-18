import os
import sys
import json
import time
import wave
import math
import subprocess as sp
from pathlib import Path

TEMP_SITE = Path(r"C:\Users\L\AppData\Local\Temp\panelmind-review-1218")
if TEMP_SITE.exists():
    sys.path.insert(0, str(TEMP_SITE))

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(r"d:\控制柜工作台")
FRAMES_DIR = Path(r"C:\Users\L\.gemini\antigravity\brain\9cec8789-5887-47f1-a934-50ade2efe6c5\scratch\s7_1500_frames")
FRAMES_DIR.mkdir(parents=True, exist_ok=True)
OUT_VIDEO = ROOT / "视频" / "S7-1500_ET200SP控制柜全流程设计实录.mp4"
OUT_VIDEO.parent.mkdir(parents=True, exist_ok=True)

import imageio_ffmpeg
FFMPEG_EXE = imageio_ffmpeg.get_ffmpeg_exe()
if not Path(FFMPEG_EXE).exists():
    FFMPEG_EXE = r"C:\Users\L\AppData\Local\ms-playwright\ffmpeg-1011\ffmpeg-win64.exe"

URL = "http://127.0.0.1:18761/"
W, H = 1600, 900
FPS = 30

sys.stdout.reconfigure(encoding="utf8")

def capture_scenes():
    errors = []
    scenes = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            channel="chrome",
            headless=True,
            args=["--enable-unsafe-swiftshader"],
        )
        page = browser.new_page(viewport={"width": W, "height": H}, locale="zh-CN")
        page.set_default_timeout(8000)
        page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"))
        page.on("console", lambda m: errors.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)

        def snap(name, tag, caption, hold_sec=2.0, cursor=None):
            p = FRAMES_DIR / f"{name}.png"
            page.screenshot(path=str(p))
            scenes.append({
                "file": str(p),
                "name": name,
                "tag": tag,
                "caption": caption,
                "hold": hold_sec,
                "cursor": cursor or [W // 2, H // 2],
            })
            print("Captured:", name, tag)

        def box_center(loc):
            b = loc.bounding_box()
            return [round(b["x"] + b["width"] / 2), round(b["y"] + b["height"] / 2)] if b else [W // 2, H // 2]

        # Load app cleanly with networkidle so CSS & chunks load 100%
        page.goto(URL, wait_until="networkidle")
        page.wait_for_selector("main")
        page.wait_for_function("() => document.styleSheets.length > 0 && document.styleSheets[0].cssRules.length > 100")
        page.wait_for_timeout(500)

        # 1. Onboarding wizard -> select 800x2000x600 template
        if page.locator("text=新建控制柜工程向导").count() > 0:
            tpl_select = page.locator("select").filter(has_text="800×2000×600").first
            if tpl_select.count() > 0:
                try:
                    opt_val = page.evaluate("""() => {
                        const opts = [...document.querySelectorAll('option')];
                        const m = opts.find(o => o.textContent.includes('800×2000×600'));
                        return m ? m.value : '';
                    }""")
                    if opt_val:
                        page.locator("select").first.select_option(opt_val)
                except Exception:
                    pass
            snap("01_wizard", "新建向导", "第一步：打开新建控制柜向导，选定 800×2000×600 落地控制柜", 2.0, box_center(page.get_by_text("创建控制柜工程", exact=True).first))
            # Close wizard without overwriting disk S7-1500 project (use safe temp name if needed)
            name_inp = page.locator(".guide-modal input").first
            if name_inp.count() > 0:
                name_inp.fill("临时演示草稿")
            page.get_by_text("创建控制柜工程", exact=True).first.click()
            page.wait_for_timeout(800)

        # 2. Open Project Library and load S7-1500_ET200SP_标准控制柜 (exact row XPath)
        lib_btn = page.locator("header button", has_text="工程库").first
        lib_btn.click()
        page.wait_for_timeout(500)
        snap("02_proj_mgr", "磁盘工程库", "打开本机工程库，选择 105 器件 / 389 连线西门子 S7-1500 控制柜工程", 2.0, box_center(lib_btn))
        row = page.locator('//div[div/b[text()="S7-1500_ET200SP_标准控制柜"]]//button[contains(text(), "打开切换")]').first
        row.click()
        page.locator(".item").filter(has_text="XT_24V").first.wait_for(state="attached", timeout=10000)
        page.wait_for_timeout(800)

        # 3. 2D Mounting Plate Overview
        snap("03_2d_plate", "2D 安装板", "7 排分区布局：进线电源+双24V、CPU 1511+ET200SP、48路继电器及端子排", 2.5, [480, 420])

        # 4. Double click A1 (CPU 1511-1 PN)
        a1 = page.locator(".item").filter(has_text="A1").first
        c_a1 = box_center(a1)
        a1.dblclick(force=True)
        page.wait_for_timeout(500)
        snap("04_prop_cpu", "CPU 属性", "双击 A1 (CPU 1511-1 PN)：查看 PROFINET IP 192.168.0.1 与接线端子", 2.2, c_a1)

        # 5. Double-click XT_24V (force=True bypasses SVG wire overlay) to inspect FBS jumper bridges
        xt24 = page.locator(".item").filter(has_text="XT_24V").first
        c_xt = box_center(xt24)
        xt24.dblclick(force=True)
        page.wait_for_timeout(500)
        snap("05_prop_xt24", "端子短接片", "选中 XT_24V：+24V / 0V 物理短接片 (FBS) 支持 2D/3D/原理图三端同步", 2.0, c_xt)

        # 6. Switch to Front Door (15" TP1500 + Main Nameplate)
        door_tab = page.get_by_text("前柜门", exact=True).first
        door_tab.click()
        page.wait_for_timeout(700)
        snap("06_front_door", "前柜门布局", "前柜门仅配置西门子 15 寸触摸屏 TP1500 Comfort 与工业主铭牌 NP1", 2.2, [580, 420])

        # 7. Open Nameplate Studio
        np_btn = page.get_by_text("铭牌工作台", exact=True).first
        np_btn.click()
        page.wait_for_timeout(700)
        snap("07_nameplate", "铭牌工作台", "进入铭牌工作台可视化排版，1:1 预览并支持雕刻 DXF 导出", 2.0, [750, 440])

        # 8. Split view & 3D view + motion
        page.get_by_text("分屏", exact=True).first.click()
        page.wait_for_timeout(1200)
        snap("08_split", "2D+3D 联动", "切换分屏模式：左侧前柜门与右侧 3D 柜体实时联动对照", 2.2, [1050, 450])

        page.get_by_text("3D", exact=True).first.click()
        page.wait_for_timeout(1200)
        snap("09_3d_open", "3D 数字孪生", "3D 全景：双 24V 电源、S7-1500+ET200SP、48路继电器、门屏及护套管走线", 2.4, [900, 450])

        # Freeze rAF to capture smooth 3D door close/open/explode motion
        page.evaluate("""() => {
            let orig = window.requestAnimationFrame.bind(window);
            window._fq = [];
            window.requestAnimationFrame = (f) => window._fq.push(f);
            window._stepFrame = () => {
                const q = window._fq;
                window._fq = [];
                q.forEach(f => f(performance.now()));
            };
            window._resumeRaf = () => {
                window.requestAnimationFrame = orig;
                window._stepFrame();
            };
        }""")
        for btn_lbl, tag, cap in [
            ("关门", "3D 关门校验", "关门动画：15寸 TP1500 嵌入式安装与动态扫掠间隙检查"),
            ("开门", "3D 开门复位", "开门 115°：跨门电源与 PROFINET 网线统一经左侧护套管弯折"),
            ("爆炸视图", "3D 爆炸视图", "展开爆炸视图：直观检验顶盖、底座、侧板、安装板与门板装配层级"),
            ("合拢", "3D 合拢", "一键合拢复原三维总装视图"),
        ]:
            loc = page.get_by_text(btn_lbl, exact=True).first
            c_btn = box_center(loc)
            loc.evaluate("b => b.click()")
            for fi in range(10):
                page.evaluate("() => { window._stepFrame(); window._stepFrame(); }")
                p = FRAMES_DIR / f"anim_{btn_lbl}_{fi:02d}.png"
                page.screenshot(path=str(p))
                scenes.append({
                    "file": str(p),
                    "name": f"anim_{btn_lbl}_{fi:02d}",
                    "tag": tag,
                    "caption": cap,
                    "hold": 0.14 if fi < 9 else 0.7,
                    "cursor": c_btn,
                })
        page.evaluate("() => window._resumeRaf()")
        page.wait_for_timeout(400)

        # 9. Smart Optimization & Footer Engineering Audit
        opt_btn = page.get_by_text("智能优化", exact=True).first
        opt_btn.click()
        page.wait_for_timeout(600)
        snap("10_optimize", "智能工程分析", "智能优化：24V 预算(28.5%)、热功耗(369W/47℃)及 WDV1/WDH3 爆槽预警", 2.8, [680, 420])
        close_opt = page.get_by_text("关闭", exact=True).last
        if close_opt.count() > 0:
            close_opt.click()
        else:
            page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        audit_btn = page.locator("footer button").first
        audit_btn.click()
        page.wait_for_timeout(600)
        snap("11_audit", "自动错误审计", "工程检查共检出 112 项问题（含 59 条 GB 5226.1 强弱电混槽告警与线径提示）", 2.6, [680, 460])
        close_audit = page.get_by_text("关闭", exact=True).last
        if close_audit.count() > 0:
            close_audit.click()
        else:
            page.keyboard.press("Escape")
        page.wait_for_timeout(300)

        # 10. Schematic 63 sheets (collapse left library for clear full-sheet preview)
        page.get_by_text("原理图", exact=True).first.click()
        page.wait_for_timeout(1500)
        collapse_btn = page.locator('aside h3 button[title*="折叠"]').first
        if collapse_btn.count() > 0:
            collapse_btn.click()
            page.wait_for_timeout(400)

        for s_prefix, tag, cap in [
            ("P1", "原理图目录 =AA", "自动合成 63 页 A3 矢量原理图册：G1–G5 合规门禁 100% 通过"),
            ("P2", "电源配电 =DY", "进线电源系统图：正交母线连接 QF0–QF4、双 24V 电源与门跨接地线"),
            ("P3", "控制回路 =KZ", "二次控制原理图：48 路超薄继电器线圈溯源与触点去向表"),
            ("P15", "PLC I/O =PLC", "ET 200SP DI1 16 通道满脚位原理图与实配线号映射"),
            ("P37", "端子排图 =XT", "XT_24V 端子排矢量图：自动标识 +24V / 0V 短接片与外部去向"),
            ("P63", "通讯拓扑 =NET", "最后 1 页拓扑暴露出误将 AI/AQ 模拟量线归入通讯拓扑的软件 Bug"),
        ]:
            btn = page.locator(".sch-sheet-btn", has_text=s_prefix).first
            if btn.count() > 0:
                btn.scroll_into_view_if_needed()
                btn.click()
                page.wait_for_timeout(450)
                snap(f"12_sch_{s_prefix}", tag, cap, 2.2, box_center(btn))

        # 11. Export Delivery Center
        exp_btn = page.get_by_text("导出", exact=True).first
        exp_btn.click()
        page.wait_for_timeout(600)
        snap("13_export", "工程交付中心", "一键导出整柜完整 A3 交付图册、前门开孔 SVG/CNC、号码管清单与 BOM", 2.8, [720, 400])

        browser.close()

    # Clean up temporary wizard draft files from projects/ and projects/backups/
    for draft_dir in (ROOT / "projects", ROOT / "projects" / "backups"):
        if draft_dir.exists():
            for fp in draft_dir.glob("临时演示草稿*.panelmind.json"):
                fp.unlink(missing_ok=True)
            for fp in draft_dir.glob("*临时演示草稿*.panelmind.json"):
                fp.unlink(missing_ok=True)

    with open(FRAMES_DIR / "timeline.json", "w", encoding="utf8") as f:
        json.dump({"errors": errors, "scenes": scenes}, f, ensure_ascii=False, indent=2)
    print("Capture complete! Total keyframes:", len(scenes), "Errors:", errors)
    return scenes, errors

def render_video(scenes):
    font_title = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 22)
    font_cap = ImageFont.truetype("C:/Windows/Fonts/msyhbd.ttc", 26)

    def make_banner(tag, caption):
        pad_x = 24
        tw = font_title.getlength(tag)
        cw = font_cap.getlength(caption)
        bw = int(min(W - 40, pad_x * 2 + tw + 36 + cw))
        bh = 58
        im = Image.new("RGBA", (bw, bh), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((0, 0, bw - 1, bh - 1), radius=14, fill=(10, 26, 36, 238), outline=(45, 212, 191, 200), width=2)
        d.text((20, 29), tag, font=font_title, fill="#5eead4", anchor="lm")
        lx = int(20 + tw + 16)
        d.line((lx, 15, lx, 43), fill=(94, 234, 212, 160), width=2)
        d.text((lx + 16, 29), caption, font=font_cap, fill="#ffffff", anchor="lm")
        return im

    total_frames = sum(max(1, int(round(s["hold"] * FPS))) for s in scenes)
    duration_sec = total_frames / FPS
    print(f"Rendering {total_frames} frames ({duration_sec:.1f}s @ {FPS}fps) -> {OUT_VIDEO}")

    # Synthesize subtle clean click + ambient audio track
    sr = 48000
    audio_samples = np.zeros(int(duration_sec * sr), dtype=np.float32)
    t_acc = 0.0
    prev_tag = None
    for s in scenes:
        if s["tag"] != prev_tag:
            idx0 = int(t_acc * sr)
            q = np.arange(min(4000, len(audio_samples) - idx0)) / sr
            if len(q) > 0:
                click_sig = 0.12 * np.sin(2 * math.pi * 1100 * q) * np.exp(-q * 140)
                audio_samples[idx0:idx0 + len(q)] += click_sig
            prev_tag = s["tag"]
        t_acc += s["hold"]

    wav_path = FRAMES_DIR / "track.wav"
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes((np.clip(audio_samples, -0.95, 0.95) * 32000).astype("<i2").tobytes())

    proc = sp.Popen(
        [
            FFMPEG_EXE,
            "-loglevel", "error",
            "-y",
            "-f", "rawvideo",
            "-pix_fmt", "rgb24",
            "-s", f"{W}x{H}",
            "-r", str(FPS),
            "-i", "-",
            "-i", str(wav_path),
            "-c:v", "libx264",
            "-preset", "veryfast",
            "-crf", "17",
            "-pix_fmt", "yuv420p",
            "-c:a", "aac",
            "-b:a", "128k",
            "-shortest",
            "-movflags", "+faststart",
            str(OUT_VIDEO),
        ],
        stdin=sp.PIPE,
    )

    banner_cache = {}
    frame_idx = 0
    for si, s in enumerate(scenes):
        base = Image.open(s["file"]).convert("RGBA")
        if base.size != (W, H):
            base = base.resize((W, H), Image.Resampling.LANCZOS)
        key = (s["tag"], s["caption"])
        if key not in banner_cache:
            banner_cache[key] = make_banner(s["tag"], s["caption"])
        banner = banner_cache[key]
        bx = (W - banner.width) // 2
        by = H - 80

        n_frames = max(1, int(round(s["hold"] * FPS)))
        cx, cy = s["cursor"]
        for fi in range(n_frames):
            frame = base.copy()
            # Draw cursor
            d = ImageDraw.Draw(frame)
            if fi < 8:
                r = 8 + fi * 4
                d.ellipse((cx - r, cy - r, cx + r, cy + r), outline=(45, 212, 191, max(40, 220 - fi * 24)), width=3)
            poly = [(cx, cy), (cx + 3, cy + 24), (cx + 9, cy + 18), (cx + 14, cy + 28), (cx + 19, cy + 25), (cx + 14, cy + 15), (cx + 22, cy + 15)]
            d.polygon(poly, fill=(15, 23, 42, 240), outline=(255, 255, 255, 255))
            # Overlay banner & bottom progress bar
            frame.alpha_composite(banner, (bx, by))
            prog_w = int(W * (frame_idx + 1) / total_frames)
            d.rectangle((0, H - 5, prog_w, H), fill=(13, 148, 136, 255))
            proc.stdin.write(frame.convert("RGB").tobytes())
            frame_idx += 1

    proc.stdin.close()
    rc = proc.wait()
    if rc != 0:
        raise RuntimeError(f"ffmpeg exited with code {rc}")
    print("Video rendered OK:", OUT_VIDEO, "Size bytes:", OUT_VIDEO.stat().st_size)

if __name__ == "__main__":
    if "--render-only" in sys.argv and (FRAMES_DIR / "timeline.json").exists():
        data = json.loads((FRAMES_DIR / "timeline.json").read_text(encoding="utf8"))
        scenes = data["scenes"]
        print("Loaded timeline.json keyframes:", len(scenes), "Errors:", data.get("errors"))
    else:
        scenes, errors = capture_scenes()
    render_video(scenes)
