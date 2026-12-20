# 日本跨年行程助手（双人实时可编辑 PWA）

克制、高实用度的移动端旅行协作网页：支持口令解锁、双人实时同步、离线可读、一键精确 Google Maps 导航与全屏日文打车卡。

> **隐私设计**：公开仓库内不含任何个人行程、酒店地址或预订信息。所有真实数据均存放在你的 Supabase 云端数据库中，受 Row-Level Security 保护，输入共享口令前后端不返回任何数据。

## 3 分钟免费上线步骤（GitHub Pages + Supabase）

1. **创建免费 Supabase 项目**：打开 [supabase.com](https://supabase.com) 用 GitHub 登录，新建一个免费项目（建议选 Tokyo 或 Singapore 区域）。
2. **建表**：进入 Supabase 左侧 `SQL Editor`，粘贴执行 `supabase/schema.sql`。
3. **导入你的加密行程数据并设置口令**：在本项目根目录运行（将口令改为你们想设的 4~8 位数字或字母）：
   ```bash
   SUPABASE_URL="你的Project URL" \
   SUPABASE_SERVICE_ROLE_KEY="你的service_role key" \
   TRIP_PASSCODE="你们的口令" \
   npm run seed
   ```
4. **推送到 GitHub 开启免费 GitHub Pages**：
   - 在 GitHub 新建一个仓库并 push 本项目（`private/` 已被 `.gitignore` 忽略，绝不会上传）。
   - 在仓库 `Settings → Secrets and variables → Actions` 添加两个 Repository Secrets：
     - `VITE_SUPABASE_URL`
     - `VITE_SUPABASE_ANON_KEY`
   - 在 `Settings → Pages` 将 Source 选为 `GitHub Actions`。
   - 推送完成后即可获得专属 HTTPS 链接，微信发给对方打开并「添加到主屏幕」。
