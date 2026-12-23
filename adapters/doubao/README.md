# 豆包工作 / 扣子（Doubao Work / Coze）接入 Pozoo MCP 指南

在豆包工作或扣子（Coze）的智能体 / 工作流中，可通过 **远程 MCP（Streamable HTTP）** 直接连接 Pozoo 破竹，无需手写每个 REST 接口定义，一次配置即可获得 44 项扁平工具与 3 份只读指南资源。

## 1. 接入配置

- **MCP 端点**：`https://api.pozhuai.com/mcp`
- **协议类型**：Streamable HTTP（JSON-RPC 2.0）
- **鉴权方式**：
  - 支持 OAuth 2.1 的宿主：直接填 URL 走浏览器一键确认授权；
  - 需静态密钥的工作流节点：在 [app.pozhuai.com/integrations?tab=keys](https://app.pozhuai.com/integrations?tab=keys) 创建按最小作用域（`read` / `tools` / `jobs`）和日积分上限受控的 `pz_live_*` 密钥，配置请求头 `Authorization: Bearer pz_live_...`（切勿把密钥写进公开提示词或对话记录）。

## 2. 离线一键 Skill 包（可选）

如果当前豆包工作桌面端或企业版支持导入本地 Skill `.zip` 包，也可直接从 [GitHub Releases](https://github.com/pozoo-org/pozoo-plugins/releases/latest) 下载 `pozoo-doubaowork-v*.zip` 导入（内置 `SKILL.md` 与零依赖 `scripts/pozoo.mjs`，通过浏览器 OAuth 2.1 一键登录直连云端 MCP）。

## 3. 开箱即用外贸双路工作流模板

参考同目录 [`workflow-prompts.json`](./workflow-prompts.json)，内置 3 组高频场景提示词，可直接粘贴进智能体系统指令或快捷入口：

1. **0 积分连通性自检**（核对账号与可用积分）
2. **阿里国际站单品双路拓客**（同步跑 B2B 线下买家 + 六平台社媒达人，先确认方向再扣分）
3. **交付打包**（0 积分生成密码门禁公开分享页与 CSV 导出）
