# 工控品牌原厂 EDZ 模型库管理与导入指南

本目录（`元器件库/EDZ原厂包/`）用于统一存放各工控品牌原厂 `.edz`（EPLAN Data Zip）数据包。

## 官方原厂 EDZ 合法获取渠道

各大工控厂商的完整 `.edz`（含原理图宏 `.ema`、3D 实体 `.stp/.step` 及原厂器件 XML 描述）受版权与 EPLAN 数据协议保护，通常通过以下官方门户下载：

1. **EPLAN Data Portal（综合最全）**
   - 涵盖：西门子（Siemens）、施耐德（Schneider）、ABB、魏德米勒（Weidmüller）、菲尼克斯（Phoenix Contact）、万可（WAGO）、三菱、欧姆龙、图尔克、倍加福、台达、汇川等。
   - 获取方式：在 EPLAN Electric P8 / Pro Panel 内登录 EPLAN ID，批量加入购物车并导出 `.edz` 至本目录对应品牌子文件夹。

2. **菲尼克斯电气 Phoenix Contact EPLAN P8 File Generator（公开订货号批量生成）**
   - 地址：`https://www.phoenixcontact.com/en-be/products/eplan-p8-file-generator`
   - 常用端子/继电器/电源订货号示例：`3044076`（UT 2.5）、`3209510`（PT 2.5）、`2966171`（PLC-RSC 24DC/21）、`2904600`（QUINT4-PS/1AC/24DC/5）。

3. **西门子 Siemens Industry Online Support (SIOS) / CAx Download Manager**
   - 地址：`https://support.industry.siemens.com`（搜索订货号如 `6ES7214-1AG40-0XB0`、`3RT2026-1BB40`，勾选 EPLAN 宏/STEP 后打包导出）。

4. **魏德米勒 Weidmüller / 万可 WAGO / 施耐德 / 国产（正泰/汇川/联捷）**
   - 魏德米勒：Weidmüller Online Product Catalog (`catalog.weidmueller.com`) -> EPLAN P8 Export / STEP。
   - 万可 WAGO：WAGO Smart Designer / EPLAN Data Portal。
   - 国产（汇川、正泰、联捷等）：厂商官网「资料下载中心 -> EPLAN 宏库 / STEP 3D 图库」。

## 在 PanelMind 中一键导入 EDZ

1. 将下载好的 `.edz` 文件放入对应品牌目录，或留在电脑任意位置。
2. 点击 PanelMind 左侧边栏顶部的 **「导入 EDZ」** 按钮，支持一次多选 `.edz` 文件。
3. 系统会自动解包其中的 `parts.xml` 尺寸、订货号、2D 轮廓及 STEP 3D 实体，合并入 `元器件库/自定义补充` 并立即刷新器件库。

也可运行抓取检测脚本尝试拉取免登录公开源：
```powershell
python scripts/fetch_public_edz.py
```
