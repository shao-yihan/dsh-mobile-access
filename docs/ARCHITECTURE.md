# 架构与生命周期

## 目标

让一个已经能运行的 DSH 通过用户自己的域名在手机/平板上访问，并且让用户只需要做两件事：

1. 说出一个托管在 Cloudflare 的域名；
2. 在浏览器里完成一次 Cloudflare 授权。

其余步骤由 Host 插件自动完成。

## 数据流

```
DSH 对话 / Agent
      │  tool call: mobile_access
      ▼
index.js (Host)
  ├─ ensureBinary()          找现有的 cloudflared；否则下载官方 release
  ├─ certExists()?           没有 → cloudflared tunnel login（返回 authUrl，下次继续）
  ├─ ensureDshHostConfig()   configEditor: connection.trustedHosts += hostname
  │                           web-runtime.publicUrl = https://hostname
  ├─ ctx.webServer.getOrigin() → 当前本地端口（DSH 重启换了端口也没问题）
  ├─ ensureTunnel()           cloudflared tunnel list/create（复用同名 tunnel）
  ├─ routeDns()               cloudflared tunnel route dns [--overwrite-dns] <tunnel> <hostname>
  └─ start()                  写 cloudflared.yml，spawn `cloudflared tunnel --config … run <id>`

手机/平板 ──HTTPS── Cloudflare Edge ──加密隧道── 本机 cloudflared ──HTTP── 127.0.0.1:<DSH 端口>
```

## 状态

- `state.json`：`hostname`、`tunnelName`、`tunnelId`、`enabled`、`lastError`、`updatedAt`。不含任何凭据。
- `cloudflared.yml`：每次启动按当前端口重写；包含 tunnel id、credentials-file 路径、ingress hostname、`httpHostHeader`。ingress 末尾是 `http_status:404`。
- `cloudflared.log`：cloudflared 自己的运行日志。
- Cloudflare 证书/tunnel 凭据只存在 cloudflared 默认的 `~/.cloudflared/`。

## 自动运行

`apply(ctx)` 中用一个箭头：

1. `webServer.tapIndex` 注册移动端 meta 注入；
2. `tools.register` 注册 `mobile_access`；
3. 1.5s 后读取 `state.json`，如果 `enabled && hostname && cert` 存在，就用**当前** `ctx.webServer.getOrigin()` 重新写配置并启动 tunnel。

因此 DSH 每次重启后，只要 `state.json` 仍启用，隧道就自动跟着新端口跑；不需要操作系统计划任务。

## 失败与重试

- 登录链接不会让工具阻塞等待用户：第一次 `enable` 启动后台 `cloudflared tunnel login`，解析它的授权 URL 后立即返回。用户完成授权后再次 `enable` 即可。
- 登录进程 / 运行进程都只在 `TunnelManager` 实例里；`ctx.effect` 清理时调用 `dispose()`，停止后台进程。
- Cloudflare `route dns` 默认不覆盖现有 DNS。报错 “already exists” 时返回提示，用户确认后传 `overwriteDns: true`。
- `handleStatus` 会把 `lastError`、`logTail`、`running`、`localOrigin`、`loggedIn` 一并返回，方便 Agent 对症处理。
- `configEditor` 不可用时不会中断隧道创建：返回的 `warnings` 包含手动 YAML 片段。可是在这些设置生效前，DSH 可能拒绝该 Hostname；Agent 应向用户展示 warnings。

## 移动端呈现半

- `src/mobile-meta.js`：在 `<head>` 末尾注入一个立即执行的脚本。只对 iPhone/iPod（始终）和 iPad（仅 standalone）设置 `viewport-fit=cover`、`apple-mobile-web-app-capable`、`apple-mobile-web-app-status-bar-style=black-translucent`，并在 standalone 时给 `<html>` 加 `data-dsh-mobile-access-standalone`。其他环境原样不动。
- `client.js`：通过 `window.__ModuleLoader__.load` 注入一个 `<style>`，退出时移除。CSS 只在 ≤1200px 生效；其中 `data-dsh-mobile-access-standalone` 的 100vh 高度修复只用于 ≤600px，iPad 不使用（iPadOS 26 窗口模式会页面过高）。
- 所有 `:has()`、全屏 `backdrop-filter` 都避免使用，减少滚动/重绘时的重算和 GPU 开销。
- 样式只针对 DSH 本体核心 UI 的类名（如 `.mP3x-q_frame`、`.V4vHZW_scroll`、`.GRgSLq_root`、`.GRgSLq_dock` 等）；不包含任何第三方插件的专属规则。测试 `test/plugin.test.mjs` 会检查 `client.js` 中所有类选择器都属于 DSH 核心前缀。
- 其他用户自己电脑上的插件：远程访问只是把当前这台 DSH 的 Web 入口通过 Tunnel 开放给手机。DSH 会按该用户 profile 的插件配置向手机浏览器发送 Web 客户端插件；Host 端插件仍在电脑上执行。本项目不复制、不打包、也不启用任何第三方插件，也不读写它们的配置；只需运行用户自己的 DSH 插件集即可。

## 为什么不用 Cloudflare API Token

使用 `cloudflared tunnel login` 的 OAuth 授权是 Cloudflare 官方为本地源站设计的流程：不让用户为了本插件额外创建/粘贴高权限 API Token；插件也不需要理解用户账号的 API 权限。代价是首次需要一次浏览器授权。

## 为什么不做成独立代理

用户要的是继续使用同一个 Desktop DSH 的会话与历史；Node 插件就在 DSH 进程里，能直接拿到当前 webServer 端口，并且可以随 DSH 启停，无需再维护第二个常驻进程/服务器。
