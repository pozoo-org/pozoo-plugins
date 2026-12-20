# Claude Desktop / Claude.ai / Claude Code 接入 Pozoo MCP

## 方式一：Claude Code（CLI 一行接入）

```bash
claude mcp add --transport http pozoo https://api.pozhuai.com/mcp
```

首次使用会自动拉起浏览器进入 `app.pozhuai.com/oauth/authorize`；若浏览器已登录工作台，免重复输密码一键确认即完成授权。

## 方式二：Claude.ai / Claude Desktop（远程 Connector）

1. 打开 **Settings → Connectors / Integrations → Add custom connector**。
2. 填入远程 MCP 地址：`https://api.pozhuai.com/mcp`。
3. 认证选择 **OAuth**，点击连接并在浏览器一键确认授权。
4. 发送 0 积分冒烟指令：
   > 请先调用 `pozoo_account_status` 查看我的破竹账号与可用积分，确认连通后停下来等我指示。

## 配合 Skill 使用（可选）

可将 [`../../skills/pozoo-growth/SKILL.md`](../../skills/pozoo-growth/SKILL.md) 复制到你的 Claude Skills 目录，AI 会自动遵循 0 积分先查余额、先确认方向再跑任务、自动出密码分享页等最佳实践。
