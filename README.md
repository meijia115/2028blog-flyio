# 岁月博客（PHP + SQLite）

宣纸书斋美学的个人数字庭院。无算法推荐、无红点焦虑，生产运行时零第三方依赖，开箱支持 SQLite 单文件部署与 **Fly.io 新加坡节点自动部署**。

---

## 项目简介与特性亮点

- **宣纸书斋美学**：统一 `1200px` 书籍版心（前后台一致），保留纸纹、书脊、朱砂印章与章节目录排版，摒弃浮夸组件与深色花哨切换。
- **零第三方运行时依赖**：纯原生 PHP（≥ 7.4，推荐 8.3）+ SQLite/MySQL + 原生 JS/CSS，无 Composer / Node 运行时依赖；Python 脚本仅用于本地开发构建（`tools/`）。
- **10 文件分层词频字体切片**：全量内置开源 SIL OFL 1.1 字体（`font-display: swap`，不白屏且保证加载完成即切换为指定字体），并支持后台一键切换 **本机直出（Fly.io 新加坡推荐默认）** 或 **R2 / 外部字体库**：
  - **思源宋体（Noto Serif SC Web）** `400` / `700`（6 片）：列表标题、卷标、文内 H2-H3 与常规衬线文字。
  - **霞鹜文楷（LXGW WenKai Screen）** `400`（3 片）：正文默认书斋阅读体验。
  - **马善政（Ma Shan Zheng）** `400`（1 片，已子集化至 58 KB）：书脊与书法标题点缀。
- **文章阅读字号调节**：阅读页顶部工具栏内置极简 `A-` / `A+` 四档字号切换（`15px` / `17px` 默认 / `19px` / `21px`，联动行高调整），基于 `data-action` 事件委托与 `localStorage`（`sy-article-font-size`）自动记忆偏好，零内联脚本。
- **安全与现代能力**：无 Nonce 严格 CSP（配置外置 JSON + 零内联脚本 / 零内联 `onclick=`，兼容 `304` 与 CDN 缓存）、后台 TOTP 两步验证（防重放）、会话管理、Turnstile 人机校验、RSS 2.0 订阅、SEO Meta / JSON-LD 结构化数据、按年懒加载岁月长卷与 Schema v10 复合索引。
- **多存储后端支持**：支持本机 `uploads/`、S3 / Cloudflare R2 对象存储及 OpenList 网盘挂载，私密资源统一隔离校验。

---

## Fly.io 新加坡节点自动部署指南（推荐）

仓库已内置 `Dockerfile`、`docker/entrypoint.sh`、`fly.toml` 与 GitHub Actions 自动部署工作流（`.github/workflows/deploy-fly.yml`）。

### 架构说明

| 配置项 | 值 | 说明 |
| --- | --- | --- |
| 应用名 | `2028blog-flyio` | 默认访问地址 `https://2028blog-flyio.fly.dev` |
| 节点区域 | `sin`（新加坡） | 兼顾亚洲访问延迟 |
| 计算规格 | `shared-cpu-1x` / `256mb` | 常开不休眠（`auto_stop_machines = "off"`、`min_machines_running = 1`） |
| 持久化卷 | `blog_data` → `/data`（`1 GB`） | 持久保存 `config.php`、SQLite `data/` 与 `uploads/` |
| 实例策略 | `--ha=false`（严格单机） | 避免多机并发导致 SQLite 锁冲突，并控制费用在额度内 |

> 容器启动脚本 `docker/entrypoint.sh` 会自动初始化 `/data/data`、`/data/uploads`（含 `.htaccess` 与 `index.html` 防护文件），将站点内 `data/`、`uploads/` 软链至 `/data/`，并通过 `SY_CONFIG_PATH=/data/config.php` 确保安装向导生成的 `config.php` 原子写入并持久保存在 `/data/config.php`，重启或重新部署绝不丢失配置。

### 3 步上线流程

1. **配置 GitHub Secret**：在 GitHub 仓库 → `Settings` → `Secrets and variables` → `Actions` 中新增 `FLY_API_TOKEN`（通过 Fly.io 后台或 `flyctl tokens create deploy` 生成）。
2. **推送触发自动部署**：向 `main` 分支推送代码（或在 Actions 页面手动点击 `workflow_dispatch`）。工作流会幂等检查并自动创建应用 `2028blog-flyio`、在 `sin` 区域创建 `1 GB` 卷 `blog_data`，并执行 `flyctl deploy --remote-only --ha=false`。
3. **完成网页安装向导**：访问 `https://2028blog-flyio.fly.dev`，按向导选择 SQLite 数据库、设置站点名称与管理员账号即可上线。

### 绑定自定义域名与真实 IP

1. 绑定域名并签发证书：
   ```bash
   flyctl certs add yourdomain.com --app 2028blog-flyio
   ```
   按输出提示在 DNS 中添加对应的 `A` / `AAAA`（或 `CNAME`）与验证记录。
2. 登录博客后台 → 系统设置 → 将 **「IP 获取模式」** 设为 **`xff`**（反向代理场景从 `X-Forwarded-For` 解析真实访客 IP，确保登录限速、反垃圾与留言记录准确）。

### 免费额度与流量避坑指南

- **月固定成本估算**（`sin` 区域单机常开）：
  - 计算资源（`shared-cpu-1x` / `256mb`）：约 `$1.94 / 月`
  - 持久化卷（`1 GB`）：约 `$0.15 / 月`
  - 合计：约 **`$2.09 / 月`**，低于 Fly.io 早期 `$5 / 月` 免费额度参考线（**注意**：若同一 Fly.io 账号下运行多个应用，总账单超过 `$5` 可能会触发全额计费，请留意后台账单页最新政策与用量）。
- **存储方式与出站流量关系**：

| 存储方案 | 公开资源访问路径 | 私有资源访问路径 | 是否消耗 Fly.io 出站流量 |
| --- | --- | --- | --- |
| **S3 / Cloudflare R2** | 302 直连对象存储 / CDN | 302 临时签名直连 | **否**（推荐，省流量） |
| **OpenList** | 直连外部地址 | 走博客服务端中转 | 公开 **否** / 私有 **是** |
| **本机 Local（`/data/uploads`）** | 经 Fly.io 容器直出 | 经 Fly.io 容器鉴权输出 | **是**（大图/视频多时注意流量） |

---

## 虚拟主机 / 传统 VPS 部署说明

项目完全兼容常规 Apache / Nginx 虚拟主机与传统 VPS（未设置 `SY_CONFIG_PATH` 时自动读写站点根目录 `config.php`，与 Fly.io 模式互不影响）。

1. **环境要求**：
   - PHP `≥ 7.4`（推荐 `8.2 / 8.3`）
   - 必需扩展：`pdo`、`pdo_sqlite`（或 `pdo_mysql`）、`mbstring`、`json`、`openssl`
   - 推荐扩展：`curl`、`gd`（jpeg/png/webp/freetype）、`exif`、`zip` / `zlib`
2. **上传文件**：将项目代码上传至网站根目录（**无需**上传 `tools/`、`docker/`、`Dockerfile`、`fly.toml`、`.github/`）。
3. **目录权限**：确保以下目录对 PHP 运行用户可写：
   - 网站根目录（用于安装时生成 `config.php`；安装完成后可收紧权限，保留 `config.php` 只读/0640）
   - `data/`（SQLite 数据库、日志、缓存、安装锁）
   - `uploads/`（本机附件与备份目录）
4. **访问安装**：浏览器打开站点域名自动跳转 `install.php`，完成环境检查与初始化后自动写入 `data/install.lock` 并锁定安装程序。

> Apache 默认自带 `.htaccess` 规则（禁止访问 `data/`、`core/`、`app/`、`tools/`、`docs/`、`config.php`、`AUDIT_REPORT.md`、`*.zip` 及上传目录高危脚本，支持后台开关伪静态）。若使用 Nginx / Caddy，请参照相同规则封禁上述敏感路径并将不存在的路径转发至 `index.php`。

---

## R2 外部字体库配置教程（小白版，可选）

博客**默认从当前服务器 `assets/fonts/` 加载三套自定义字体**。

> **建议**：部署在 **Fly.io 新加坡节点**时，通常保持默认 **「本机直出」** 比 Cloudflare R2 更快（可复用同一条 HTTP/2 连接、少一次跨境握手；实测国内直连 R2 有时超过 3 秒）。只有需要分流带宽时才建议切到 R2。

1. **创建 R2 存储桶并绑定自定义域名**（如 `s3.example.com`，**不要**用 `r2.dev`）。
2. **配置 CORS 跨域规则**（若桶同时用于网盘直传，请保留 `PUT`/`POST` 和 `ETag`）：
   ```json
   [
     {
       "AllowedOrigins": ["https://你的博客域名.com"],
       "AllowedMethods": ["GET", "HEAD", "PUT", "POST"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag", "Content-Length", "Content-Type"],
       "MaxAgeSeconds": 86400
     }
   ]
   ```
3. **上传 `assets/fonts/` 内全部 11 个文件**（`fonts.css` + 10 个 `.woff2`）到桶内 `fonts/` 目录。
4. **后台一键切换**：系统设置 → 基础设置 → 字体资源来源 → 选「R2 / 外部字体库」→ 填入 `https://你的域名/fonts`（**不要多加桶名**）→ 点「检测连通性」→ 底部保存。
5. **关于字体分片**：本机直出建议维持 2–3 档（6–10 个文件）；放到 R2 上如需进一步提速，可按字频拆为 **30–60 片（每片 30–60 KB）**，切勿拆成几百个极小片。

---

## 字体与静态资源维护

### 12 文件字体切片结构（`assets/fonts/`）

| 字体文件 | 字体族名 | 字重 | 分片说明 |
| --- | --- | --- | --- |
| `noto-serif-sc-400-p1~p3.woff2` | `Noto Serif SC Web` | `400` | 3 片：p1 含高频 800 字 + 全站 UI/干支/农历/ASCII/标点，p2/p3 补齐常用 3500+ 字 |
| `noto-serif-sc-700-p1~p3.woff2` | `Noto Serif SC Web` | `700` | 3 片：用于文章列表标题、卷标、文内 H2/H3 |
| `noto-serif-sc-900-p1~p2.woff2` | `Noto Serif SC Web` | `900` | 2 片：p1 覆盖全部导航词/频道名/大写年份/干支农历，p2 兜底自定义频道名 |
| `lxgw-wenkai-400-p1~p3.woff2` | `LXGW WenKai Screen` | `400` | 3 片：按字频无损拆分原单文件（3910 字全保留） |
| `ma-shan-zheng-400.woff2` | `Ma Shan Zheng` | `400` | 1 片：原封保留，页面 `<link rel="preload">` 预加载 |

### 重建命令（仅本地开发使用，不引入生产依赖）

```bash
# 1. 重建 12 个 WOFF2 字体切片与 assets/fonts/fonts.css（依赖 fonttools + brotli）
#    官方源字体与 8105 字频表缓存于 /tmp/sy-font-cache/，不提交进仓库
python3 tools/build-fonts.py

# 2. 安全合并与压缩全部 CSS bundle / min 文件（二选一：PHP CLI 零依赖 / Python）
php tools/build-assets.php
python3 tools/build-assets.py
```

---

## 许可证

- 项目代码遵循根目录 [LICENSE](LICENSE)（MIT License）。
- 内置字体遵循 SIL Open Font License 1.1（Source Han Serif SC / Noto Serif SC、LXGW WenKai、Ma Shan Zheng）。
