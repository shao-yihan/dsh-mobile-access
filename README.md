# dsh-mobile-access

给 DeepSeek Harness（DSH）一键配置**手机 / 平板远程访问**的插件：用户只需要提供一个托管在 Cloudflare 的域名，插件就会准备 `cloudflared`、引导一次浏览器授权、创建/复用 Tunnel、绑定 DNS、把域名加入 DSH 的信任列表并启动隧道。之后手机/平板打开自己的域名就能继续使用同一个 DSH，历史和会话实时共享。

同时自带一套仅小屏生效的手机/平板界面优化：iPhone 灵动岛安全区、透明状态栏、PWA 元信息、紧凑头部/消息边距、抽屉可读性等。

> 这是原来的手机/平板布局思路 + 手工 Cloudflare Tunnel 配置的通用化版本。客户端样式只针对 **DSH 本体 UI**，不依赖任何第三方插件；本项目不打包、不复制、不启用其他插件。它不会修改 DSH 安装目录；所有远程连接都通过 Cloudflare Tunnel 连回当前这台正在运行的 DSH。

## 功能

- **一键远程访问（核心）**：输入 `https://dsh.example.com`，自动完成 Tunnel 创建、DNS 路由、DSH 信任域名设置、启动隧道。
- **随 DSH 自动运行**：只要 DSH 启动时远程访问处于开启状态，插件会用当前的本地 Web 端口自动拉起隧道，无需额外的计划任务。
- **移动端 PWA 体验**：注入必要的 `<meta>`，在 iPhone/iPad 主屏幕 Web App 中实现透明状态栏 / 安全区适配；手机端底部高度修复针对 iOS 26 的 `100dvh` 问题。
- **手机/平板布局（DSH 本体）**：≤1200px 收紧标题栏、消息边距和输入区；手机隐藏 DSH 自带的输入框统计 dock；包含手机/Pad 安全区、滚动锁定与 iOS PWA 状态栏适配。**不包含**任何第三方插件的专属样式，也不改写第三方插件的 DOM（没装任何第三方插件也能完整工作）。
- **纯 DSH 插件**：通过标准 DSH 工具 `mobile_access` 调用；无独立服务、无数据库、无 npm 运行依赖。

## 其他用户自己电脑上的插件，怎么在手机上用

这是本项目与“把某个人的插件抄进模板”最根本的区别：

- 手机访问的是**用户自己那台电脑上正在运行的 DSH**。Cloudflare Tunnel 只是把 HTTPS 请求转发回本机 `127.0.0.1:<当前 DSH 端口>`，并不是另起一个手机版 DSH。
- 用户 DSH profile 里已启用的 **Web 客户端插件**，会由 DSH 自己的插件系统随页面下发给手机浏览器；**Host 端插件**继续在用户电脑上运行、由同一个 DSH 进程响应手机上的请求。所以用户在自己电脑上装了什么插件（以及它们的配置），手机连上后就自然用到什么插件——不需要在手机上重装，也不需要本项目知道插件名字。
- `dsh-mobile-access` 不会打包、复制或激活任何第三方插件；它只通过 DSH 配置编辑器修改两条**本体**配置（`connection.trustedHosts` 与 `web-runtime.publicUrl`），不会改其他插件的配置或数据。
- 内置 CSS 只作用于 DSH 本体核心布局类名（见 `test/plugin.test.mjs` 的允许前缀测试），不隐藏、不改色、不重排第三方插件自己的 UI；第三方插件内部的设置页、浮窗、HUD、动画仍由该插件自行提供。
- 不同第三方插件对手机浏览器/触摸屏的适配程度由插件自己决定。如果某个插件在手机上显示拥挤或与紧凑布局冲突，可以在插件管理器里停用本插件，或停用/改用该插件自己的移动端设置。

## 前置条件

1. 已安装并能正常使用的 DSH 0.3.x（桌面版 / 带 Web 的 profile）。
2. 一个**托管在 Cloudflare** 的域名或子域名，例如 `dsh.example.com`。域名接入 Cloudflare（修改 NS 或接入域名）需要你先完成，插件不能替你注册域名或改 NS。
3. 能在这台电脑上打开浏览器，登录拥有该域名的 Cloudflare 账号（仅首次授权需要）。
4. 操作系统：Windows x64 / Linux x64 / Linux arm64 可自动下载 `cloudflared`；macOS 或其他架构请先安装 `cloudflared`（例如 `brew install cloudflared`）并确保它在 `PATH` 中，或设置环境变量 `CLOUDFLARED_BIN`。也可以把 `cloudflared` 放进 `~/.cloudflared/`。

> 网络要求：运行 DSH 的电脑需要能访问 Cloudflare（cloudflared 出站长连接）和 GitHub（自动下载 cloudflared 时）。

### 域名在哪里注册

域名需要你自备（本插件不代注册、不代付款、也不修改 NS）。常见选择：

- **Cloudflare Registrar**（<https://www.cloudflare.com/products/registrar/>）：直接在 Cloudflare 账号里购买，注册后域名默认就在 Cloudflare 托管，最省事；支持的后缀和价格以 Cloudflare 页面为准。
- **其他注册商**（如 Porkbun、Namecheap、GoDaddy、阿里云、腾讯云等）：买好后，在注册商控制台把域名的 **Nameservers（NS）** 改成 Cloudflare 分配给你的两个 nameserver。NS 生效通常几分钟到 24 小时不等，生效后再回来运行本插件。

也可以用已有域名的子域名（例如 `dsh.example.com`）；只要该域名已经接入 Cloudflare 即可。插件只会在你授权的域名下为指定主机名创建一条 Tunnel DNS 路由。

## 安装

在目标机器上执行：

```powershell
dsh plugin --profile desktop add "github:shao-yihan/dsh-mobile-access"
```

仓库地址：<https://github.com/shao-yihan/dsh-mobile-access>。也可以下载本仓库，在 DSH 的插件管理器中通过「添加插件」选择本目录。

> 本仓库同时是一个标准 DSH bundle：`cordis.patch.yml` 插入 Host 行 `dsh-mobile-access`，`client.js` 通过 `dsh.client` 自动加载。

## 快速开始（在 DSH 对话里完成）

直接用自然语言告诉 DSH，例如：

> 帮我把 `dsh.example.com` 设成手机远程访问地址，用 `mobile_access` 插件。

Agent 会调用 `mobile_access` 工具。典型流程：

1. **首次调用**：工具返回
   ```json
   { "ok": true, "status": "login_required", "hostname": "dsh.example.com", "authUrl": "https://dash.cloudflare.com/..." }
   ```
   把 `authUrl` 在电脑浏览器打开，**你自己**登录 Cloudflare、选择对应域名并授权。不要把这步交给 Agent，也不要把 Cloudflare 密码/验证码发给 Agent。
2. 授权完成后告诉 DSH「授权好了」，Agent 再调用 `mobile_access`（`action: "enable"`，`site` 可省略）。插件会完成剩余步骤，返回 `status: "running"` 和 `publicUrl`。
3. 手机/平板访问 `publicUrl`，按 DSH 自带的登录流程登录：
   - 在已登录 DSH 的电脑浏览器里打开 **设置 → 远程连接 → 生成二维码**，用移动设备扫码；或
   - 直接用移动浏览器访问 `publicUrl` 并用 DSH 的登录方式登录。
4. 在移动浏览器里「添加到主屏幕」，可当作独立 Web App 使用；手机/平板样式会自动生效。

### 常用工具调用

| 用户目的 | `action` | 主要参数 |
|---|---|---|
| 开启远程访问 | `enable` | `site: "https://dsh.example.com"`（首次必传；之后可省略沿用已保存域名） |
| 查看状态 | `status` | — |
| 停止隧道 | `disable` | — |
| 重新走 Cloudflare 浏览器授权 | `login` | — |
| 覆盖已有 DNS 记录 | `enable` | `overwriteDns: true`（**只有确认要覆盖时**） |
| 自定义 Tunnel 名称 | `enable` | `tunnelName: "my-dsh-tunnel"`，默认 `dsh-mobile-access` |

工具成功后的返回示例：

```json
{
  "ok": true,
  "status": "running",
  "hostname": "dsh.example.com",
  "publicUrl": "https://dsh.example.com",
  "tunnelName": "dsh-mobile-access",
  "tunnelId": "xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx",
  "localOrigin": "http://127.0.0.1:52345",
  "pid": 12345,
  "warnings": []
}
```

## 它会改哪些地方

| 位置 | 内容 |
|---|---|
| `~/.cloudflared/cert.pem` | `cloudflared tunnel login` 生成的 Cloudflare 账号授权证书（由 cloudflared 自己写入，插件不读取内容） |
| `~/.cloudflared/<tunnel-id>.json` | Tunnel 凭据（cloudflared 创建，插件只引用路径） |
| Cloudflare | 创建/复用名为 `dsh-mobile-access` 的 Tunnel；在所选域名的 DNS 里添加/更新指向该 Tunnel 的 CNAME |
| DSH profile（经官方 `configEditor`） | `connection` 行的 `trustedHosts` 追加域名；`web-runtime` 行的 `publicUrl` 设为 `https://<域名>`。若编辑器不可用，返回 `warnings` 并附手动配置片段 |
| `<DSH_HOME>/mobile-access/state.json` | 插件自己的状态（域名、tunnel 名称/ID、是否启用、DNS 是否已绑定、最后错误）；**不含 token/密码** |
| `<DSH_HOME>/mobile-access/cloudflared.yml`、`cloudflared.log` | 自动生成的 Tunnel ingress 配置与日志 |
| 页面 `<head>` 与客户端样式 | 仅移动/PWA 体验相关的 meta 和 CSS；`client.js` 只注入一个 `<style>`，不替换 DSH 根节点 |

`<DSH_HOME>` 默认是 `~/.dsh`，可用环境变量 `DSH_HOME` 覆盖。

DSH 的 `connection.trustedHosts` 和 `web-runtime.publicUrl` 是让自定义域名被 DSH 网关接受、并让 DSH 生成正确公网地址所必需的；如果你不想让插件自动改这两行，可以安装后使用 `configEditor` 不可用的 profile，或按工具返回的 `warnings` 手动配置。

## 停止、切换域名、卸载

- **停止当前隧道**：让 Agent 调用 `mobile_access` 的 `action: "disable"`。插件会杀掉自己启动的 cloudflared 子进程，并把 `enabled` 设为 false，因此下次 DSH 启动不会自动拉起。
- **换域名**：再次 `enable` 并传新的 `site` 即可（旧 DNS 记录不会自动删除，请到 Cloudflare 控制台清理；Tunnel 会复用）。
- **卸载插件**（DSH 插件管理器或 `dsh plugin --profile desktop remove dsh-mobile-access`）会移除 Host 行与客户端样式；子进程随插件销毁停止。**不会删除** Cloudflare Tunnel、DNS 记录，以及 DSH 的 `trustedHosts` / `publicUrl` 值。需要彻底还原时：

  ```powershell
  cloudflared tunnel route dns --help   # 查看 DNS 命令
  cloudflared tunnel delete dsh-mobile-access
  # 然后在 DSH profile 的 cordis.patch.yml 中手动移除 trustedHosts 里的域名，并把 publicUrl 改回原值
  ```

- **插件升级/重启时**：旧实例的 cloudflared 子进程会被停掉；新实例在 1.5 秒后按当前本地端口重新生成配置并启动。

## 安全说明

- Cloudflare 授权由**用户在浏览器里**完成；插件只启动 `cloudflared tunnel login` 并读取它打印的授权 URL。本插件不接收、不保存 Cloudflare 密码、验证码、API Token 或 Tunnel 凭据内容。
- 公网地址由 Cloudflare 提供 HTTPS，但访问 DSH 仍然需要 DSH 自己的登录态。**不要把「设置 → 远程连接」里的一次性二维码或 token 链接发给别人。**
- 隧道只把入站请求转发到 `http://127.0.0.1:<当前 DSH Web 端口>`；不会暴露你电脑上的其他端口。
- 获取到 `authUrl` 后如果没在浏览器完成授权，登录子进程会留在后台等待；`disable` 或插件重载会清掉。重新 `enable` 会复用当前授权链接。
- 想把公网访问彻底关掉：先在 Agent 里 `disable`，再到 Cloudflare Zero Trust / DNS 删除对应 Tunnel 与 CNAME。

## 已知限制 / 设计取舍

- **任意网站不支持**：本项目的“自己的网站”指**你自己部署的 DSH**，不是给任意网页套移动端外壳。任意网站需要反向代理 + 针对各站点的 DOM 适配，超出本插件范围。
- **首次授权需人工**：Cloudflare 要求浏览器登录并选择域名；插件会引导，但不能代替用户授权。
- **域名必须先接入 Cloudflare**；并且 DNS 记录已存在时默认不覆盖（需显式 `overwriteDns: true`）。
- **macOS 自动下载 cloudflared 未实现**：请手动安装（`brew install cloudflared`）或设置 `CLOUDFLARED_BIN`。Windows x64 / Linux x64 / arm64 自动下载官方 GitHub Release 二进制。
- **iPad 顶部状态栏**：只有 iPad 以主屏幕独立 Web App 打开时才有机会透明；iPad 的 Safari / Chrome 标签页中那条是系统/浏览器 UI。iPadOS 26.1 还存在系统级回归，会把 `black-translucent` 渲染成不透明黑条，网页侧无法强制。iPad **不使用**手机上的 `100vh` 高度修复，因为 iPadOS 26 窗口模式下它可能让页面高于可视窗口。
- **样式选择器依赖 DSH 0.3 的 DOM 类名**（如 `.mP3x-q_frame`、`.V4vHZW_scroll`、`.GRgSLq_root` 等）。DSH 大版本升级后如果这些类名变化，移动布局的部分效果可能失效；远程访问（Node Host 半）不受影响。
- **没有常驻守护进程**：Tunnel 的生命周期跟随 DSH 插件；DSH 意外崩溃/被强杀时 cloudflared 子进程可能残留，此时 `disable` 或任务管理器中结束 `cloudflared` 即可。
- **只支持一个 tunnel / 一个域名**：再次 `enable` 会覆盖当前域名并复用同一个 tunnel；不会并行维护多个域名。

## 故障排查

| 现象 | 处理 |
|---|---|
| `未找到 cloudflared` | Windows x64 / Linux 会自动下载官方二进制到 `<DSH_HOME>/mobile-access/bin/`；其他平台先安装 `cloudflared` 并加入 `PATH`，或设置 `CLOUDFLARED_BIN` |
| 一直 `login_required` 或没有 `authUrl` | 看 `cloudflared.log`；确认系统浏览器可打开；用 `action: "login"` 重新发起授权 |
| `DNS 记录 ... 已存在` | 到 Cloudflare DNS 检查该主机名；确认可覆盖后调用 `enable` 并设置 `overwriteDns: true` |
| 手动删过 Cloudflare 记录后公网打不开 | 插件会记住已绑定过 DNS 并跳过重复路由。加 `overwriteDns: true` 再 `enable` 一次可重新创建/修正记录 |
| 返回 `warnings` 提到 trustedHosts / publicUrl | 自动改 DSH 配置失败；按 warning 里的 YAML 片段手动合并到 DSH profile 的 `cordis.patch.yml` 并重启 DSH |
| 公网打开空白 / WebSocket 失败 | 查看 `status` 的 `running/localOrigin`，并确认 DOM/隧道健康：`cloudflared tunnel info <name>`；确认 DSH 还在这台机器这个端口上运行 |
| 手机加载旧页面 | iOS 主屏幕 Web App 会缓存旧页；删除旧图标后从新 URL 重新“添加到主屏幕”，或使用带 `?v=` 的新地址 |
| 手机/Pad 卡顿 | 远程访问本身只做转发；卡顿通常来自用户自己安装的插件重特效、动画壁纸或超长会话。先对比停用相关插件后的差别，或换一个短会话测试 |
| 想确认现在状态 | 让 Agent 调 `mobile_access` `action: "status"`，返回 `running`、`publicUrl`、`loggedIn`、`lastError` 等 |

日志与状态位于 `<DSH_HOME>/mobile-access/`：`state.json`、`cloudflared.yml`、`cloudflared.log`。日志中可能包含 Tunnel 名称/ID 与连接信息，分享前请先脱敏。

## 本地开发与测试

需要 Node.js ≥ 22.12（DSH 自带的运行时可用）。

```powershell
node --test
node --check index.js
node --check client.js
```

项目没有 npm 依赖，也不需要构建步骤。

## 目录结构

```
index.js              Host 插件入口：注册 mobile_access 工具、注入移动端 meta、自动拉起隧道
client.js             客户端样式（手机/平板布局 + 状态栏安全区）
src/core.js           纯函数：域名校验、Tunnel YAML、cloudflared 输出解析
src/cloudflared.js    cloudflared 发现/下载、登录、Tunnel/DNS、运行/停止
src/dsh-config.js     通过 configEditor 写入 trustedHosts / publicUrl
src/mobile-meta.js    手机/Pad 的 PWA meta 注入脚本
src/state.js          插件自身状态存储（不参与 DSH profile 配置）
cordis.patch.yml      DSH bundle 入口
locale/               插件管理器显示文案
docs/                 设计与发布说明
test/                 Node 内置测试运行器的单元测试
```

## 仓库维护（GitHub）

- 代码仓库：<https://github.com/shao-yihan/dsh-mobile-access>（默认分支 `main`）。
- 不需要 npm 发布即可安装；如果以后发布到 npm，用户也可以 `dsh plugin --profile desktop add dsh-mobile-access`。
- 发版前检查：`git tag v0.1.0`、`LICENSE`、`locale/*.json`、`icon.svg` 与 `files` 白名单包含所有运行所需文件。维护与发布步骤见 [docs/PUBLISHING.md](./docs/PUBLISHING.md)。

## English

See [README.en.md](./README.en.md) for a short English overview.

## License

MIT
