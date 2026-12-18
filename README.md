<div align="center">

# PanelMind · 开源工业电气控制柜 2D/3D 智能设计平台

**从柜体选型、2D 布局、自动分槽布线、3D 数字孪生到 EPLAN 风格 A3 原理图与 CNC 加工交付包的一体化开源工作台**

[![License: MIT](https://img.shields.io/badge/License-MIT-0d9488.svg)](LICENSE)
[![Build Windows EXE](https://github.com/ZouQiLin/PanelMind/actions/workflows/release-windows-exe.yml/badge.svg)](https://github.com/ZouQiLin/PanelMind/actions/workflows/release-windows-exe.yml)
[![Node.js](https://img.shields.io/badge/Node.js-22%2B-339933?logo=node.js&logoColor=white)](package.json)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)](requirements.txt)
[![DeepWiki](https://img.shields.io/badge/DeepWiki-AI_%E6%BA%90%E7%A0%81%E8%A7%A3%E8%AF%BB-6366f1)](https://deepwiki.com/ZouQiLin/PanelMind)

[一键部署与使用](#-一键部署与安装矩阵) · [AI 助手部署与源码解读](#-ai-一键部署与源码问答) · [核心功能](#-%E6%A0%B8%E5%BF%83%E5%8A%9F%E8%83%BD%E4%B8%8E%E7%89%B9%E6%80%A7) · [Windows EXE 打包](#-windows-exe-%E5%AE%89%E8%A3%85%E5%8C%85%E6%9E%84%E5%BB%BA) · [仓库结构](#-%E4%BB%93%E5%BA%93%E7%9B%AE%E5%BD%95%E7%BB%93%E6%9E%84)

</div>

> ⚠️ **开源说明**：本项目仍在持续迭代完善中，目前定位为面向电气工程师与自动化成套厂的轻量级开源设计工具，欢迎提交 Issue、PR 或扩充元器件库模型。本仓库**已完整内置 3,200+ 工控元器件库（`元器件库/` 与 `library/`）**，个人工程项目目录（`projects/`）默认不上传至 Git。

---

## ✨ 核心功能与特性

| 模块 | 核心能力 |
|---|---|
| **📐 2D 智能布局编辑器** | 安装板 / 前柜门 / 左右侧板多视角编辑；TS35 导轨与 `50×50 mm` 线槽自动对齐；重叠与近槽干涉红/橙预警；双击槽轨尺寸直改；器件图离屏缓存与 `rAF` 拖拽节流，百台器件流畅操作 |
| **🧊 3D 数字孪生仿真** | Three.js 实时三维柜体；`0°–165°` 开合门扫掠碰撞检查；左侧护套管统一跨门束线、门跨 PE 接地线；爆炸视图、线槽盖开关、密集导线几何合批与 `.glb` 三维总装导出 |
| **⚡ 14 套工业标准回路** | 内置单相/三相进线+4P防雷、启保停、正反转、**星三角降压 (Y-Δ)**、**变频器 (VFD)**、**双水泵轮换**、S7-200 SMART / **S7-1500+交换机**、4路继电器组、**安全继电器急停**、柜内照明温控及门控按钮灯组，支持自定义宏模板 |
| **🔀 自动布线与工程校核** | 最短路径入槽布线、强弱电分槽预警（GB 5226.1）、导线线径自动校核、24V DC 电源容量预算、散热功耗与强迫风冷闭环选型 |
| **📑 EPLAN 风格矢量原理图** | 由 2D 布局连线自动合成目录 (`=AA`) / 配电 (`=DY`) / 控制 (`=KZ`) / PLC (`=PLC`) / 端子 (`=XT`) / 通讯 (`=NET`) A3 多页矢量原理图册，支持等电位线号同步、G1–G5 合规门禁与整册 PDF 打印 |
| **🏭 加工与交付清单导出** | 一键导出 **整柜 A3 完整交付图册 (PDF)**、安装板与柜门开孔 **CAD DXF**、前柜门 CNC 开孔 SVG/CSV、三维下料线表、号码管打号机清单、导轨/线槽 2 米定长套裁与工业铭牌雕刻 DXF |
| **📦 完整工控器件库** | 仓库内置 **3,200+ 工控器件**（西门子 S7-200 SMART / S7-1500 / ET 200SP / TP1500、施耐德、明纬、菲尼克斯、威纶通、步科、昆仑通态、正泰、德力西等），支持 **EPLAN `.edz` 与 `.step/.stl/.obj` 3D 模型** 在线导入 |

---

## 🚀 一键部署与安装矩阵

### 1. Windows 安装包 / 绿色版（推荐普通用户）
- 前往 [**GitHub Releases**](https://github.com/ZouQiLin/PanelMind/releases) 下载：
  - `PanelMind-Setup-x64.exe`：标准 Windows 向导安装包（自动创建桌面快捷方式与卸载程序）
  - `PanelMind-Windows-x64-Portable.zip`：绿色免安装压缩包，解压后双击 `PanelMind.exe` 即可打开工作台
- 或通过 GitHub Actions 页面的 [**Build Windows Installer & Portable EXE**](https://github.com/ZouQiLin/PanelMind/actions/workflows/release-windows-exe.yml) 手动触发云端构建下载最新安装包。

### 2. Windows 本地源码一键运行（开发者）
在 Windows PowerShell 中执行以下命令（需提前安装 Python 3.11+ 与 Node.js 20+）：
```powershell
git clone https://github.com/ZouQiLin/PanelMind.git ; cd PanelMind
python -m pip install -r requirements.txt ; npm ci ; npm run build ; python panelmind.py
```
启动后自动打开 Chrome 工作台，访问地址：`http://127.0.0.1:18761/`（日常可直接双击根目录 `PanelMind.cmd` 启动）。

### 3. Docker / Docker Compose 一键部署
```bash
git clone https://github.com/ZouQiLin/PanelMind.git && cd PanelMind
docker compose up -d --build
```
部署完成后访问 `http://localhost:18761/`，工程数据持久化挂载在容器 `/app/data` 卷中。

### 4. 云平台一键部署按钮

| 平台 | 一键链接 | 说明 |
|---|---|---|
| **Render** | [![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ZouQiLin/PanelMind) | 读取仓库 [`render.yaml`](render.yaml) 一键部署免费容器 |
| **GitHub Codespaces** | [![Open in GitHub Codespaces](https://github.com/codespaces/badge.svg)](https://codespaces.new/ZouQiLin/PanelMind) | 云端零本地环境直接打开代码与运行服务 |
| **Zeabur / Railway** | 导入仓库 `https://github.com/ZouQiLin/PanelMind` | 自动识别根目录 [`Dockerfile`](Dockerfile) 并监听 `PORT` 启动 |

---

## 🤖 AI 一键部署与源码问答

本仓库已内置面向 AI 编程助手的清单文件 [`llms.txt`](llms.txt)，支持以下一键直达链接：

- 🔍 **AI 自动生成仓库源码全景文档**：[**在 DeepWiki 中阅读 PanelMind**](https://deepwiki.com/ZouQiLin/PanelMind)
- 📄 **AI 上下文协议文件**：[`llms.txt`](https://raw.githubusercontent.com/ZouQiLin/PanelMind/main/llms.txt)
- 💬 **一键唤起 AI 帮你部署**：
  - [**用 ChatGPT 引导部署 PanelMind**](https://chatgpt.com/?q=请阅读%20https://raw.githubusercontent.com/ZouQiLin/PanelMind/main/llms.txt%20并一步步带我在本机或%20Docker%20部署运行%20PanelMind%20控制柜工作台)
  - [**用 Claude 引导部署 PanelMind**](https://claude.ai/new?q=请阅读%20https://raw.githubusercontent.com/ZouQiLin/PanelMind/main/llms.txt%20并帮我分析架构或完成本地/云端一键部署)

> 💡 **把下面这段话直接发给 Cursor / Antigravity / Codex / Claude Code 等本地 AI 助手，即可全自动完成拉取、构建、测试与启动：**
> ```text
> 请克隆 https://github.com/ZouQiLin/PanelMind.git 到本地，阅读根目录 llms.txt，自动安装 Node 与 Python 依赖、构建前端 dist、运行 npm test 验证，并帮我启动 PanelMind 工作台服务。
> ```

---

## 📦 Windows `.exe` 安装包构建

如需在本地打包独立的 Windows `.exe` 程序（支持 `PanelMind.exe`、`PanelMind-Windows-x64-Portable.zip` 及 Inno Setup 安装包 `PanelMind-Setup-x64.exe`）：

```powershell
python -m pip install -r requirements.txt pillow pyinstaller
npm ci
python scripts/build_exe.py
```

- 打包脚本：[scripts/build_exe.py](scripts/build_exe.py)
- 安装向导脚本：[scripts/PanelMind.iss](scripts/PanelMind.iss)（本机安装 [Inno Setup 6](https://jrsoftware.org/isinfo.php) 后可自动生成 `PanelMind-Setup-x64.exe`）
- 自动化发布流水线：[.github/workflows/release-windows-exe.yml](.github/workflows/release-windows-exe.yml)（推送 `v*` 标签即自动生成发布附件）

---

## 📁 仓库目录结构

| 目录 / 文件 | 用途说明 |
|---|---|
| [`src/`](src/) | React 19 + Three.js 前端源码（`core/` 数据模型与规范、`engine/` 自动布局/布线/14套回路/AI成柜、`ui/` 2D/3D/原理图/铭牌界面、`outputs/` DXF/SVG/PDF/BOM 导出） |
| [`元器件库/`](元器件库/) | **随仓库开源分发**：12 大工控分类目录、`自定义补充/`（含 S7-1500/ET 200SP 满脚位与 TP1500 触摸屏）、原厂型号参数与图片 |
| [`library/`](library/) | **随仓库开源分发**：`base.json`、`extra.json` 主索引与产品缩略图资源 |
| [`panelmind.py`](panelmind.py) | 本地与云端服务入口（端口 `18761`，兼容 PyInstaller 打包路径与 Docker `0.0.0.0` 模式） |
| [`scripts/`](scripts/) | `.edz` 解析器 (`catalog.py`)、Windows `.exe` 打包 (`build_exe.py` / `PanelMind.iss`)、库审计与 3D 转换脚本 |
| [`tests/`](tests/) | Node 单元测试（`npm test`，39 项工程回归测试）与 Python 服务集成校验（`tests/check_service.py`） |
| `projects/` *(已忽略)* | 本地用户工程与自动备份目录（已在 `.gitignore` 中排除，不会上传到 GitHub） |

---

## 🧪 测试与开发

```powershell
npm run build                    # 构建 dist/ 运行包
npm test                         # 运行 39 项核心逻辑与交付包单元测试
python -B tests/check_service.py # 校验服务接口、器件库完整性与项目管理读写
```

## 📄 开源协议

基于 [MIT License](LICENSE) 开源发布，欢迎 Star、Fork 与贡献工控元件库模型。
