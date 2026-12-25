# 发布与维护

## 仓库信息

- GitHub：<https://github.com/shao-yihan/dsh-mobile-access>
- 默认分支：`main`
- 安装：`dsh plugin --profile desktop add "github:shao-yihan/dsh-mobile-access"`
- 当前采用 MIT License；没有 npm 发布依赖（纯 GitHub 安装即可用）。

## 首次发布的步骤（已完成）

1. 在 GitHub 新建空公开仓库 `dsh-mobile-access`（不初始化 README/.gitignore/license）。
2. 本地执行：
   ```powershell
   git init -b main
   git add .
   git commit -m "feat: initial dsh-mobile-access plugin"
   git remote add origin https://github.com/shao-yihan/dsh-mobile-access.git
   git push -u origin main
   ```
3. 确认 README / README.en 与 `package.json` 中的仓库地址为 `shao-yihan/dsh-mobile-access`。

## 后续维护

1. 建议在 GitHub About 填写：`One-click Cloudflare Tunnel remote access + phone/tablet polish for DeepSeek Harness`，topic 加 `deepseek-harness`、`dsh-plugin`、`cloudflare-tunnel`、`pwa`。
2. 发 release tag（例如 `git tag v0.1.0 && git push --tags`）。
3. 改动后运行 `node --test`、`node --check index.js`、`node --check client.js`。
4. 如果以后发布到 npm，用户也可以 `dsh plugin --profile desktop add dsh-mobile-access`；但 GitHub 安装始终是主路径。

## 安装验证步骤（在另一台/临时 profile）

1. 安装后 `dsh --profile <name> --dump-config` 应看到 `dsh-mobile-access` Host 行和 client bundle。
2. 在 DSH 里询问「列出可用工具」，应出现 `mobile_access`。
3. 调 `mobile_access {action:"status"}` → `{ ok:true, status:"stopped", ... }`。
4. 用测试域名（已托管 Cloudflare）调 `enable` → 应返回 `login_required` + `authUrl`；完成浏览器授权后再次 `enable` → `running` + `publicUrl`。
5. 公网打开 `publicUrl` 应得到 DSH 登录页/应用；手机/平板布局生效；`disable` 后公网不可用。
6. `disable` 后 DSH 重启，确认不会自动启动隧道；再 `enable` 后重启 DSH，确认隧道自动恢复。

## 版本注意

- 运行时依赖只使用 Node ≥22.12 内置模块和 `fetch`。
- 没有构建步骤；`client.js` 是浏览器可直接执行的文件。
- 如果未来 DSH 修改了移动布局 class（如 `.mP3x-q_frame`、`.GRgSLq_root`），只影响 `client.js` 的视觉优化；远程访问和 `mobile_access` 工具仍可正常使用。
