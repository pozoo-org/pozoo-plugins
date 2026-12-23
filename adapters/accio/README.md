# 阿里 Accio Work 接入 Pozoo · 破竹插件指南

本目录维护面向 **阿里 Accio Work** 的标准离线插件包（`pozoo-accio-v<version>.zip`）。插件内置零外部依赖的单文件 MCP 客户端 `pozoo-cli`，自动对接 Pozoo 破竹 `https://api.pozhuai.com/mcp` 全部 44 项工具，服务端后续新增工具无需重装即可自动可用。

## 1. 获取并导入插件包

- **方式 A（推荐，直接下载）**：前往本仓库 [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases) 下载最新 `pozoo-accio-v*.zip`，在 Accio Work 插件管理中直接导入安装。
- **方式 B（本机源码打包）**：在本仓库根目录执行 `npm run build:packages`，从 `dist/` 目录获取 `pozoo-accio-v*.zip`。

## 2. 一键完成浏览器授权（免重复输密码）

导入插件后，在 Accio Work 对话框中直接输入：

```text
请先用 pozoo-cli doctor 检查破竹连通性；如果未登录，请运行 pozoo-cli auth login 帮我拉起浏览器授权。
```

- 浏览器自动打开 `app.pozhuai.com/oauth/authorize`；若浏览器已登录破竹工作台，点击一次「确认授权」即可连通，无需重复输入密码。
- 新用户可直接在授权页底部注册，获赠 **100 体验积分**；与网页版共用账号、任务和积分账本。

## 3. 推荐触发指令样例

- **0 积分连通检查**：「调用 `pozoo_account_status` 查一下我的破竹账号和可用积分。」
- **阿里国际站单品双路拓客**：「这是我阿里国际站的高速吹风机产品卖点（110V/INMETRO/OEM），帮我同步在巴西找 20 家线下沙龙批发商 + 15 位 TikTok/Instagram/YouTube 美发测评达人，先停下来给我确认方向。」
- **0 积分交付加密分享页或 CSV**：「把刚跑完的任务生成带密码的在线分享页，并帮我导出高优名单到本地 CSV。」
