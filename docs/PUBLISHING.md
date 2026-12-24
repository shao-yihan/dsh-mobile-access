# 发布到 GitHub 的检查清单

1. 建一个空的公开仓库，建议名 `dsh-mobile-access`（MIT License）。
2. 在本目录执行：
   ```powershell
   git init -b main
   git add .
   git commit -m "feat: initial dsh-mobile-access plugin"
   git remote add origin https://github.com/<owner>/dsh-mobile-access.git
   git push -u origin main
   ```
3. 把 README / README.en 里的 `github:<owner>/dsh-mobile-access` 换成实际地址（或写 `<owner>` 占位并在仓库描述说明）。
4. 建议在 GitHub About 填：`One-click Cloudflare Tunnel remote access + phone/tablet polish for DeepSeek Harness`，topic 加 `deepseek-harness`、`dsh-plugin`、`cloudflare-tunnel`、`pwa`。
5. 发一个 release（例如 `v0.1.0`）；用户可直接 `dsh plugin --profile desktop add github:<owner>/dsh-mobile-access`，不依赖 npm。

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
