# PanelMind · 智能工业控制柜 2D/3D 排布与加工交付工作台 (v0.4)

> **专注自动化成套控制柜的 2D 排布、3D 装配仿真、智能布线、安装与开孔尺寸加工图交付的开源工业设计工具。**

[![License: MIT](https://img.shields.io/badge/License-MIT-0d9488.svg)](LICENSE)
[![Release: Windows EXE](https://img.shields.io/badge/Windows-EXE%20Installer-0284c7.svg)](https://github.com/ZouQiLin/PanelMind/releases)
[![Docker Ready](https://img.shields.io/badge/Docker-Ready-2496ed.svg)](Dockerfile)
[![AI Deploy](https://img.shields.io/badge/AI%20Deploy-llms.txt-7c3aed.svg)](llms.txt)

PanelMind 面向电气工程师、自动化成套厂与非标设备团队，解决传统电柜设计中**排布耗时长、干涉靠肉眼、开孔尺寸易错、下料靠手工算**的核心痛点——让你在浏览器或桌面端即可完成从**选型排布 → 3D 装配校核 → 沿槽布线 → 一键出加工开孔图与下料清单**的完整成套交付闭环。

---

## 核心功能亮点

### 1. 工业级 2D 排布与全自动尺寸标注
- **多面协同布局**：支持「安装板 / 前柜门 / 左侧板 / 右侧板」多面切换与多柜项目管理。
- **全自动尺寸链**：自动标注安装板/柜门总宽与总高、左侧纵向导轨中心距尺寸链（`R1` 及逐段轨距）、槽轨净距（支持双击直接改值）、重叠与近槽告警。
- **前柜门开孔实时可视化**：在 2D 前柜门视图直接叠加按钮 `Ø22.5` 圆孔、HMI/数显表原厂矩形开孔虚线框、中心十字靶线及 `X/Y` 中心定位坐标。
- **自定义交互标尺（`M`）**：按 `M` 键在任意视图面按网格吸附拉出多条自定义工程标尺，自动随工程保存并同步导出至 CAD `.dxf`。
- **实物级 2D 外观绘制**：深度还原西门子 **S7-200 SMART**（含阶梯式 `RS485 X20` DB9 口、信号板槽、DI/DQ 灯排）与 **S7-1200**（冷灰蓝曲面轮廓、开口括号 I/O 矩阵、制式丝印）等主力器件 2D 正视图。

### 2. 3D 真实装配仿真与物理校核
- **深柜安装板自动居中**：柜深 ≥ 500 mm 的落地控制柜默认将安装板安装在柜体中部，并自动生成 4 根镀锌深度支撑 C 型支架；支持「自动 / 居中 / 靠后 / 自定义距后背距离」灵活切换。
- **动态关门扫掠干涉检查**：实时校验前门器件（HMI、按钮、仪表）与安装板高大器件的关门碰撞与开门扫掠干涉。
- **真实 3D 沿槽走线与跨门护套管**：自动沿线槽正交布线、强弱电分槽检测、三相黄绿红相色标识、单点铰链护套管跨门汇线、默认柜门 PE 接地跨接线与 3D 线号标牌。
- **柜体必备附件**：一键开关门板图纸袋、柜顶 LED 照明灯、侧板散热风机、接地铜排与零地排。

### 3. 3,323+ 工业元器件库（开箱即用，支持 EDZ / STEP 导入）
- **全面覆盖主流品牌**：西门子、施耐德（**375+ 官方 3D STEP 实体模型，覆盖率 82%+**）、明纬、菲尼克斯、魏德米勒、正泰、ABB、汇川、欧姆龙、三菱、威图、威纶通、昆仑通态、步科等。
- **高频工控品类齐全**：PLC/IO、HMI 触摸屏、微断/塑壳/马保/双电源 ATS、接触器/热继、中间继电器/固态继电器 SSR/时间继电器/相序保护、信号隔离器/安全栅、开关电源/直流电子熔断器/冗余二极管、变频器/软启动/伺服、特种保险丝端子/双层端子/UKK 大电流分线排、数显电力仪表/报警灯塔、工业交换机/柜门编程维护口、散热温控与 EMI 滤波器。
- **自动中文清洗与智能去重**：自动清洗原厂 EDZ 外语乱码名称，同品牌同型号同宽度自动择优去重；支持导入原厂 `.edz` 与 `.step / .stp / .stl / .obj` 3D 模型及在线双击补接线点。

### 4. 成套加工与开孔交付中心（一键出车间生产资料）
- **CAD 安装板布置与柜门开孔尺寸图（`.dxf`）**：带 `DIM` 图层总尺寸链、导轨中心距链、槽轨净距、自定义标尺及前门开孔中心 `(X, Y)` 定位尺寸。
- **前柜门开孔矢量图（`.svg`）与 CNC 开孔坐标表（`.csv`）**：直接下发钣金厂激光/数冲加工。
- **全套成套加工生产包（PDF）**：含 BOM 汇总、安装板钻孔坐标表、前柜门开孔图、2000 mm 导轨/线槽定长套裁下料方案。
- **导线长度下料表 & 号码管打号机清单（`.csv`）**：三维实算导线净长与下料总长，号码管自动拆分 A/B 双端头，适配硕方/兄弟/佳能打号机。
- **工业铭牌设计工作台**：内置常用国标铭牌模板、一键生成按钮小铭牌并随按钮联动对齐、支持雕刻 `.dxf` 导出。

---

## 快速开始与一键部署

### 方式 1：Windows 桌面版（推荐 · 零环境依赖）
前往 [GitHub Releases](https://github.com/ZouQiLin/PanelMind/releases) 下载最新版：
- **标准安装包**：`PanelMind-Setup-x64.exe`（双击安装，自动创建桌面快捷方式）
- **绿色便携版**：`PanelMind-Windows-x64-Portable.zip`（解压后双击 `PanelMind.exe` 即用）

### 方式 2：本地源码一键启动（Windows / Linux / macOS）
需要 Python 3.10+ 与 Node.js 18+：
```bash
git clone https://github.com/ZouQiLin/PanelMind.git
cd PanelMind
npm install
npm run build
python panelmind.py
```
启动后浏览器自动打开 `http://127.0.0.1:18761/`。

### 方式 3：Docker 一键部署
```bash
docker compose up -d --build
# 访问 http://localhost:18761
```

### 方式 4：云端一键部署（Render）
[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/ZouQiLin/PanelMind)

### 方式 5：AI Agent 一键部署
将仓库中的 [`llms.txt`](https://raw.githubusercontent.com/ZouQiLin/PanelMind/main/llms.txt) 发给你的 AI 编程助手（Antigravity / Cursor / Claude Code / Windsurf 等），即可自动完成环境检测、构建与部署。

---

## 项目结构

```text
PanelMind/
├── panelmind.py                # 本地/云端轻量 HTTP 服务与工程持久化后端
├── src/
│   ├── core/                   # 工程数据模型、器件分类/校验引擎、端子排生成
│   ├── engine/                 # 自动布局、沿槽路由、14套标准回路、IO一键成柜
│   ├── outputs/                # CAD DXF / SVG 开孔图 / PDF 生产包 / BOM / 号码管 / 铭牌
│   └── ui/                     # 2D 画布、3D Three.js 仿真、2D 实物外观绘制、交付中心
├── 元器件库/                    # 12 大标准分类目录 + 精选/自定义补充库
├── library/                    # EPLAN 解析基础库与 3D 映射索引
├── public/assets/              # 轻量化 3D 实体网格资源
├── scripts/                    # EDZ/STEP 导入工具与 Windows EXE 打包脚本
└── tests/                      # 42 项核心工程自动化测试 + 服务接口自检
```

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎成套电气工程师与开发者提交 Issue、PR 或贡献更多主流品牌 3D 模型。
