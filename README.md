# PanelMind 目录导航

## 从 GitHub 首次安装

本机测试环境为 Windows、Python 3.13 和 Node.js 24。在仓库根目录打开 PowerShell，安装依赖并生成运行包。

```powershell
python -m pip install -r requirements.txt
npm ci
npm run build
npm test
python -B tests/check_service.py
```

启动后可访问 [本机工作台](http://127.0.0.1:18761/)。后续修改前端后重新运行 npm run build。可选的界面测试另需 Playwright 和 Chrome。仓库不含本机备份、视频、个人工程草稿及外部 EDZ 目录，文档中的本机路径仅作示例。厂家资料供项目内部使用，分享前请核对授权。

## 启动

双击根目录 PanelMind.cmd 启动，入口和端口保持不变。日常查找资料可双击根目录的“工作台导航.html”。使用旧样例前请先保存当前工程。

## 日常使用

| 目录 | 内容 |
|---|---|
| [元器件库](元器件库/) | 12 个分类目录、自定义补充、原厂包、价格表。分类文件由服务读取，避免直接改名或移走 |
| [原始资料](原始资料/) | 原厂 CAD、PDF、EDZ 清单和按资料类型预留的文件夹，空目录留作后续收件 |
| [examples](examples/) | 示例控制柜和沿槽走线演示，可用工作台的“打开”加载 |
| [功能检查记录](docs/功能检查记录.md) | 本轮通过项、已知问题、未测范围及检查命令 |
| [修改意见](docs/PanelMind修改意见与验收清单.md) | 交给开发人员的复现步骤和验收条件 |

## 开发维护

- src/main.jsx 仍是界面入口。原 src 下的模块已按用途迁移到以下四组，文件名保留。
  - core 包含 model、engineering、terminals、versions，负责项目、器件、端子和版本。
  - engine 包含 route、auto、circuits、io_generator，负责布线、自动布局和电路生成。
  - ui 包含 Cabinet、Schematic、NameplateStudio、face、GuideModals、options 和样式。
  - outputs 包含 export、pricing、nameplate，负责工程输出、核价和铭牌生成。
- panelmind.py 和 scripts/catalog.py 提供本地服务和器件解析。scripts 另含厂家采集、模型转换和库维护工具。tests 是自动测试。改前端后执行 npm test 和 npm run build，再刷新页面。
- library 存放 base.json、extra.json 和哈希图片。元器件库中的分类资料与这两个索引合并加载。public/assets 存放模型源文件，dist 是实际运行包。两处模型用途不同，保留两份。
- .packages 和 node_modules 是运行及构建依赖。根目录 index.html、package.json 和 package-lock.json 保持原位。
- docs/history 存放原来的使用说明、架构与需求，供历史追溯。docs/qa 存放检查截图。
- backups/整理前源码-20261218.zip 保存本次移动前的 src、tests、scripts、docs 及主要入口。旧增量库备份从 library 移到 backups/extra-before-v03.bak。恢复时先解压到独立目录比较，避免覆盖后来的修改。
- 该压缩包仅作源码回退。迁移电脑时请另存用户工程、元器件库、原始资料、library、public 及外部 EDZ。浏览器本机草稿、个人模板不在源码压缩包里。
