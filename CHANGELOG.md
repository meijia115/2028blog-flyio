# 更新记录

## v1.2.20（深度审计整改、R2 字体切换与 30 年规模优化）
- **导航图标抓取全面修复**：
  - `core/storage/Http.php` 与 `app/controllers/NavController.php` 支持受控重定向（解决 `alwaysdata` 等站点 301/302 跳转导致抓不到图标）、保留路径探针、`<base href>` 与相对路径补全、SVG 安全净化、ICO 魔数识别、超大图 GD 压缩至 64×64 PNG；后台新增手动上传站点图标兜底。
  - 修复 6 个缺失的 Phosphor 图标引用（`ph-toggle-right`、`ph-shield-star`、`ph-qr-code`、`ph-shield-slash`、`ph-devices`、`ph-heartbeat`）。
- **无 Nonce 严格 CSP 与 R2 外部字体库切换**：
  - 将前后台配置变量与网盘/导航交互脚本外置为 `<script type="application/json">` 与 `core.js` 公共逻辑，彻底移除页面内联 `<script>` 与 Nonce（解决 `304 Not Modified` 缓存冲突并支持 CDN 缓存 HTML）。
  - 后台「系统设置 → 基础设置」新增「字体资源来源（本机直出 / R2 外部字体库）」切换与「检测连通性」接口（默认本机直出，保留全部三套自定义字体）；`assets/fonts/fonts.css` 由 `font-display: block` 调整为 `fallback`；`README.md` 补充小白版 R2 配置教程与双档字体分片说明。
- **安全性加固**：
  - 加固 SSRF（IPv6 过渡段拦截、移除 `CURLOPT_RESOLVE` 绕过）、上传高危扩展名与 `.htaccess`/Nginx 规则、隐藏照片/文件越权校验、备份/还原（不内嵌明文 `app_key`、排除会话表、重加密 `totp_secret`、zip-bomb 防护）、TOTP 防重放与敏感操作限流、2038 年问题（`Lunar.php` / `Totp.php` / 归档查询）、`LocalDriver` 符号链接与越界防护、`S3Driver` `LIBXML_NONET`、`Sanitizer` `LIBXML_NONET`、退出登录清理草稿缓存。
  - `Auth::attempt()` 恢复并补充全局爆破告警（20 次告警、100 次硬冷却，避免单次恶意请求锁死站长）。
- **30 年规模性能与按年归档懒加载**：
  - `core/Schema.php` 升级至 `v10`：新增 `users.totp_last_step`、`albums.visible_photo_count`、`attachments.path_hash` 与多张核心复合索引；回填存量哈希并规范化 `is_hidden`。
  - `core/DB.php` 修复 `paginate()` 带括号 `ORDER BY` 剥离；`Album` / `DriveFile` 消除 `COALESCE(is_hidden,0)` 并分批 `IN` 查询；`DashboardController` 合并聚合查询；`Todo::stats()` 改为轻量字段查询；`BackupController::exportMarkdown()` 改为分批流式打包；`sitemap.xml` / `feed.xml` 增加缓存与模块启停判断。
  - 岁月长卷（`archive`）改为首屏直出最新年份 + 按年异步 JSON 懒加载 + 志/影/全部筛选；分页组件增加「跳至第 N 页」。
- **代码复用、视觉打磨与兼容**：
  - 合并 `partials/comments.php` 与 `front/guestbook.php` 公共评论模板，统一回复层级与博主显示；全局替换 `session_write_close()` 为 `Session::release()`；将 `paper-grain.png` 内联进 `shared.css` 减少首屏请求。
  - 修复 `core.js` PJAX 灯箱监听泄漏、`popstate` 哈希重复请求与全局 `FocusTrap` 性能问题；修复 `todo.js` `AudioContext` 复用与自定义确认弹窗；修复 Safari 15 缩略图 WebP→JPEG 回退、`scrollTo`/`exitFullscreen` 兼容、嵌套 `@media`、`@container` 降级、`16px` 移动端输入框防放大与打印样式。
  - 文章详情新增 `— 终 —` 尾标（保持有无目录宽度一致），首页补充右下角「印」水印与阅读指引，全站弹窗补齐 `role="dialog" aria-modal="true"` 与 `:focus-visible` 焦点环，微调 `--gold-text` / `--state-warn-text` 对比度。
- **构建脚本与通用容器**：
  - 新增零依赖 `tools/build-assets.php` 并重建全部 5 份 CSS 产物；新增不绑定平台的通用 `docker/Dockerfile`、`docker/compose.yaml` 与 `.dockerignore`。

## v1.2.19（静态资源深度瘦身与死代码清理）
- **图标库极限瘦身**：
  - 将 `app/views/admin/albums.php`、`app/views/admin/posts.php`、`app/views/front/posts.php` 与 `assets/js/pages/admin/posts.js` 中的 `ph-fill` 统一改为普通线性 `ph` 图标。
  - 删除 `assets/icons/Phosphor-Fill.woff2` 并移除 `assets/icons/phosphor.css` 中的 `Phosphor-Fill` `@font-face` 与 `.ph-fill` 规则。
  - 按全站实际使用的 155 个 `ph-*` 图标精简重写 `assets/icons/phosphor.css`（`79,022 B → 8,555 B`），并将 `assets/icons/Phosphor.woff2` 子集化（`147,380 B → 14,444 B`），验证 100% 码点覆盖。
- **书法字体精准子集化**：
  - 将 `assets/fonts/ma-shan-zheng-400.woff2` 按全站实际使用的汉字、干支、标题及数字标点精准子集化（`1,724,072 B → 59,576 B`），正文字体 `lxgw-wenkai-400.woff2` 与引用路径保持不变。
- **死样式、死代码与过时文件清理**：
  - `assets/css/shared.css`：移除已淘汰的 `.sidebar` 桌面/移动端旧规则及 0 引用的 `.file-encrypted`、`.file-encrypted.encrypted-unlocked`、`.filtered-out`（保持 `.book-container` `max-width: 1200px` 与解析动态类完整）。
  - `assets/css/tailwind-utilities.css`：逐条扫描全站后移除 74 个 0 引用静态工具类及空的 `@media (min-width:1024px)` 块。
  - `core/CnDate.php`：移除 0 引用的 `monthSeason()`。
  - `assets/js/pages/admin/settings.js`：移除旧版 `#tab-...` / `#tab-timezone` 书签 hash 兼容解析 IIFE（统一走服务端 `?tab=` / `&sub=`）。
  - 删除过时文件 `docs/SPEC.md`（及空目录 `docs/`）与 `tools/tw-classes.txt`。
- **构建与版本同步**：
  - 运行 `tools/build-assets.py` 重建 `front.bundle.css`（`168,618 B → 164,283 B`）与 `admin.bundle.css`（`176,573 B → 172,238 B`），并升级 `SY_VERSION` 至 `1.2.19`。

## v1.2.18（全站防闪烁与跨页体验优化）
- **本地字体同步加载与 `.woff2` 预加载**：
  - `app/views/partials/head.php`（`$fontMode === 'local'`）与 `app/views/install/layout.php` 将本地 `assets/fonts/fonts.css` 改为同步样式表加载，并在前台/后台头部提前以 `crossorigin` 预加载 `ma-shan-zheng-400.woff2` 与 `lxgw-wenkai-400.woff2`，消除侧栏书法标题与正文首次渲染回闪（外链 CDN 模式保持异步非阻塞）。
- **前后台桌面端外层留白与书本高度对齐**：
  - `assets/css/shared.css` 将桌面端 `body` `padding` 对齐为 `2rem`、`.book-container` `min-height` 对齐为 `85vh`（保留 `max-width: 1200px` 与移动端样式不变），消除前后台互切时的 12px 垂直跳动。
- **窄屏长文章目录 CSS 默认折叠**：
  - `assets/css/shared.css` 在 `@media (max-width: 1079px)` 下默认收起 `.article-toc-aside:not(.is-expanded)` 的目录列表与箭头状态；`assets/js/core.js` 在窄屏改用 `.is-expanded` 切换并在点击目录锚点后自动收起，消除首屏先展开再收起的跳动。
- **后台「系统设置」服务端直出指定页签**：
  - `SettingsController::page()` 与 `app/views/admin/settings.php` 支持读取 `?tab=`（`basic`/`storage`/`ai`/`security`/`backup`）与 `?sub=`（`business`/`media`）直出对应激活页签，同步更新 `dashboard.php`、`post-edit.php` 跳转链接与 `assets/js/pages/admin/settings.js` 刷新定位（同时保留 `#tab-...` 与 `#tab-timezone` 旧锚点兼容）。
- **原生跨页平滑过渡与版本同步**：
  - `assets/css/shared.css` 增加 `@view-transition { navigation: auto; }`，并在桌面端（`>= 769px`）为 `#sidebar` 固定 `view-transition-name: sy-sidebar;`（尊重 `prefers-reduced-motion`）。
  - 重建 `front.bundle.css` 与 `admin.bundle.css`，并升级 `SY_VERSION` 至 `1.2.18`。

## v1.2.17（真农历日期纠偏、长标题全端单行省略与灯箱加载提示）
- **全面修复「阳历套农历皮」并建立「数字公历 / 汉字真农历」视觉区分**：
  - `core/CnDate.php` 将 `MONTHS[12]` 由 `'腊月'` 修正为 `'十二月'`，按公历 1–12 月对应真实节气校准 `SEASONS`（如 12 月仲冬、1 月季冬），并新增 `solarMonthSeason()` 输出 `12月 · 仲冬` 式数字公历月+时令格式。
  - `core/Lunar.php` 新增 `monthDay()` 与 `monthDayParts()` 两个基于 `fromSolar()` 的真实农历格式化方法（超出 1900–2100 区间安全回退公历格式）。
  - 岁月日志列表（`app/models/Post.php`、`app/views/front/posts.php`）：月份分组标题改用 `CnDate::solarMonthSeason()`（如 `12月 · 仲冬`），行尾日期改为真实汉字农历 `_lunar_md` 并附带阳历 `title` 悬停提示。
  - 文章归档时间轴（`app/controllers/PostController.php`、`app/views/front/archive.php`）：有完整年月日的 `dated` 分组改用 `Lunar::monthDayParts()` 展示真实汉字农历日/月并附带公历 `YYYY-MM-DD` 悬停提示；仅有年月的相册分组改为阿拉伯数字公历月（如 `12月`）。
  - 评论与留言（`app/models/Comment.php`）：`Comment::cnDate()` 超过 7 天改为输出数字公历 `Y年n月j日`（如 `2026年12月12日`）。
- **首页与列表页长标题全端单行省略**：
  - 首页「最近文字」「近期光影」（`home.css`、`home.php`）、岁月日志手机端（`posts.css`）、归档时间轴（`archive.css`、`archive.php`）及生活相册卡片（`albums.css`、`albums.php`）均统一为单行省略并补全 `title` 悬停完整标题。
- **相册灯箱与文章插图灯箱切图加载提示**：
  - 在 `partials/lightbox.php` 与 `partials/post-lightbox.php` 新增 `.lightbox-loading` 居中加载浮层，并在 `shared.css` 增加加载/失败重试胶囊样式（尊重 `prefers-reduced-motion`），加载或失败时隐藏旧图消除错觉。
  - `assets/js/core.js` 为 `initLightbox()` 与 `initPostLightbox()` 引入递增 `loadSeq` 防竞态、缓存探测、`is-loading`/`is-error` 点击重试与相册灯箱相邻 `±1` 张静默预加载。
- **版本同步与打包**：
  - 重建 `front.bundle.css` 与 `admin.bundle.css`，更新 `SY_VERSION` 至 `1.2.17` 并同步 `README.md` 版本徽章。

## v1.2.16（公开文章插图正则修复、外联多 IP 稳定性优化与文档精简）
- **公开文章插图详情页 500 报错修复**：
  - 修复 `app/models/Post.php` 中 `Post::rewritePublicAttachmentImages()` 两条 `#...#i` 正则内字符集 `[?#]`、`[&#]` 未转义分隔符 `#` 导致的 PCRE 编译报错，统一转义为 `\#`。
- **外联 HTTP 与 Google Gemini AI 连接稳定性优化**：
  - `core/storage/Http.php` 新增 `resolvePublicIps()`（保持严格公网校验与防 SSRF，IPv4 优先返回去重后的全部公网 IP），并保留 `resolvePublicIp()` 向后兼容。
  - 升级 `Http::pinOpt()` 兼容单 IP 与 IP 数组，在 libcurl 7.59+ 环境下将合法公网 IP（IPv6 自动包裹 `[...]`）以逗号拼接写入 `CURLOPT_RESOLVE` 恢复故障转移，旧版自动回退单 IP；`assertPublicUrl()` 同步返回 `'ips'` 与多 IP `curl_opts`，`allowPrivateOutbound()` 调整为 `public static`。
  - `AiClient::postJson()`、`AiClient::getJson()` 与 `Auth::postTurnstileInfo()` 移除重复手动 `assertPublicUrl()`，交由 `Http::request()` 统一校验并尊重 `allow_private_outbound`；`AiClient::validateBaseUrl()` 在开启 `allow_private_outbound` 时允许内网/本地代理地址（仍拦截反斜杠与内置账号密码）。
  - `AiClient::test()` 超时放宽至 `35` 秒，`SettingsController::aiTest()` 放宽至 `@set_time_limit(50)`，改善思考链模型冷启动体验。
- **文档精简与版本同步**：
  - 精简重写 `README.md`，移除空截图占位与大表格，补充可直接复制的 Cloudflare 官方回源 IPv4/IPv6 网段及 AI 代理配置说明，并升级 `SY_VERSION` 至 `1.2.16`。
- **系统宋体跨平台回退优化**：
  - 更新 `assets/css/tokens.css` 的 `--font-serif` 为 `'Songti SC', 'STSong', 'Noto Serif SC', 'Noto Serif CJK SC', 'Source Han Serif SC', 'Source Han Serif CN', 'SimSun', 'LXGW WenKai Screen', serif`，让无内置宋体的 Android 与 Linux 设备优先命中系统思源宋体，缺失时优雅回退至本地已加载的霞鹜文楷，并同步重建 `front.bundle.css` 与 `admin.bundle.css`。

## v1.2.15（字体体系收口统一与 Caddy v2 配置修复）
- **移除思源宋体并固化系统宋体栈**：
  - 删除不再使用的 `assets/fonts/noto-serif-sc-400.woff2`，精简 `assets/fonts/fonts.css` 仅保留 `LXGW WenKai Screen` 与 `Ma Shan Zheng` 两段并将 `font-display` 调整为 `fallback`。
  - 更新 `assets/css/tokens.css` 中的 `--font-serif` 为 `'Songti SC', 'STSong', 'SimSun', serif`，确保 macOS 与 Windows 下稳定呈现系统宋体、零回闪且无伪加粗。
- **全站统一「正文 = 霞鹜文楷，标题 = 系统宋体」**：
  - 将 `shared.css`（`.article-body`）、`pages/home.css`（`.recent-card p`）、`pages/admin/drive.css`（`.drive-md-textarea`）及 `pages/admin/post-edit.css`（`.editor-textarea`）的正文排版与输入区域统一为 `var(--font-hand)`，保留文章内各级标题 `var(--font-serif)` 与代码块等宽字体。
  - 将 `pages/albums.css`（`.album-title`）与 `pages/archive.css`（`.entry-title`）统一为 `var(--font-serif)`，消除霞鹜文楷 bold 伪加粗；书法装饰字继续保持 `var(--font-calli)`。
- **文档修正与资源重建**：
  - 修复 `README.md` 中 Caddy v2 示例配置的多条匹配器格式与序号编排，同步更新版本徽章与本地字体说明。
  - 升级 `SY_VERSION` 至 `1.2.15` 并重建 `front.bundle.css` 与 `admin.bundle.css`。

## v1.2.14（前台全频道水印统一、后台移动卡片全覆盖、打印样式与文档收官）
- **前台 8 个一级频道统一汉字水印与移动适配**：
  - 为 `home.php`（「惑 / 印」）、`posts.php`（「笔 / 墨」）、`albums.php`（「光 / 画」）、`drive.php`（「阁 / 存」）、`nav.php`（「径 / 窗」）、`archive.php`（「岁 / 历」）、`guestbook.php`（「客 / 语」）、`todo.php`（「策 / 心」）统一补齐双角宣纸水印（加 `aria-hidden="true"`）与 `relative z-10` 内容层级，确保页头、正文及分页条始终处于水印之上（详情页与 404 页保持纯净无水印）。
  - 在 `shared.css` 的 `@media (max-width: 640px)` 中缩小手机端水印尺寸与边距，并在 `front.css` 为 `main.tex-paper` 增加 `overflow-x: clip;` 防止倾斜水印引起横向溢出。
- **后台其余常用表格手机端卡片化（`<= 640px`）**：
  - 复用 `.admin-mobile-cards` 机制完成网盘文件列表与分类表、相册分类表、导航好站列表与分类表、文章分类表共 6 张后台表格的手机端宣纸卡片化改造（保留网盘合集折叠行/子行显隐与导航空态 `.hidden` 显隐，桌面端布局零改动）。
- **文章详情页极简打印样式与零碎清理**：
  - 在 `front.css` 末尾新增 `@media print` 样式：打印时隐藏书脊侧栏、手机顶栏/遮罩、回到顶部、阅读进度条、返回链接、管理员编辑按钮、章节目次、上下篇导航、评论区、水印及模态弹窗/灯箱，重置容器为白底无阴影单栏全宽，并为代码块、图片、引用块设置 `break-inside: avoid`。
  - 清理 `shared.css` 空的 `.sidebar-foot {}` 与重复 `.font-calli` 声明，优化 `post-edit.php` 标签输入框提示文案。
- **文档与版本收官**：
  - 全面重写 `README.md` 并同步补全 `CHANGELOG.md`（v1.2.10–v1.2.14）；升级 `SY_VERSION` 至 `1.2.14` 并重建 `front.bundle.css` 与 `admin.bundle.css`。

## v1.2.13（长短文版式统一、登录人机验证双端对齐修复与手机端后台优化）
- **长短文版式统一**：
  - 移除 `app/views/front/post.php` 与 `front.css` 中的 `.post-no-toc` 窄版特例，使所有文章详情页统一遵循主内容区版心与排版规范；保留仅当目录项 `>= 2` 时展示的浮动「章节目次」侧栏。
- **登录弹窗 Turnstile 人机验证双端对齐修复**：
  - 手机端收紧 `#password-modal .modal-content` 左右内边距并放宽可用宽度（`width: min(94vw, 380px)`），确保 `>= 360px` 手机直接展示完整横条，不再切换为 `compact` 方块并移除 `.is-compact` 样式。
  - 重写 `.login-turnstile-box`，去掉固定 `65px` 高度与 `::after` 覆盖边框，根除 Windows 缩放下的底部双线错位；为 `< 300px` 极窄老旧屏幕保留 `flexible` 横条并动态等比缩放居中。
- **手机端后台管理与触屏热区优化**：
  - `posts.php` 文章列表启用 `.admin-mobile-cards` 手机端宣纸卡片化布局（勾选/置顶/换行标题、紧凑标签元数据与底置操作栏）；`comments.php` 留言卡片补充 `.cmt-card-actions` 虚线分隔与分组间距优化。
  - 优化 `<= 640px` 下的 `.admin-toolbar`、`.sy-select`、`.admin-search-input` 全宽适配与后台弹窗尺寸；在 `@media (pointer: coarse)` 下放宽 `.btn-sm`、`.pin-btn`、`button.secret-eye-btn`、`.cmt-reply-btn`、`.mobile-menu-btn` 与 `button.spine-close-btn` 触控热区。

## v1.2.12（后台低频设置折叠、静态面板去闪白与前台长文版心优化）
- **后台设置精简与低频项折叠**：
  - 将系统设置收敛为主页签结构，收起黑名单、邮件通知、可信反代、Turnstile 密钥配置及备份说明等低频项至可展开的 `.sy-accordion` 折叠手风琴组件，并增加未保存改动红点指示与状态摘要同步。
- **视觉与交互体验打磨**：
  - 优化前后台静态面板切换与加载过渡，减少闪白感；同步微调前台长文版心阅读间距、评论区表单按钮反馈与编辑页辅助样式。

## v1.2.11（死代码清理、前后台 CSS/JS 拆包合并与安全加固）
- **前后台静态资源拆包与合并打包**：
  - 新增零依赖构建脚本 `tools/build-assets.py`，将前台与后台样式分别合并打包为 `assets/css/front.bundle.css` 与 `assets/css/admin.bundle.css`。
  - 将后台通用脚本从 `core.js` 拆分为 `assets/js/admin-core.js`，前台仅加载精简后的 `core.js`，待办与网盘预览逻辑进一步按需拆分至页面脚本。
- **代码精简与安全加固**：
  - 清理未引用的 PHP 控制器/模型/辅助方法与冗余 CSS；补充请求与邮件发送、本机存储路径校验等细节加固。

## v1.2.10（安全提速底盘、字体精简与上传校验修复）
- **本地字体极简化提速**：
  - 将 `assets/fonts/` 精简为 `fonts.css` 与 3 个轻量 `.woff2` 子集（思源宋体、霞鹜文楷、马善政），大幅缩减磁盘占用与首次加载请求数。
- **安全与上传点校验加固**：
  - 新增后台「访客真实 IP 来源（`ip_header_mode`）」四模式配置（直连默认 / Cloudflare / Nginx 反代 / 多级 XFF），配合 `Http` 出站校验、`Backup` 与 `Upload` 文件校验补丁进一步堵截伪造与高危上传风险。
  - 加固 `nginx.conf.example` 敏感文件与上传脚本拦截规则，修复部分页面布局与样式细节。

## v1.2.9（前台全站滚动条槽位锁定与访客留言板布局稳定性修复）
- **切页横向跳动与视觉宽窄不一致修复**：
  - 在 `shared.css` 中为 `html` 增加 `scrollbar-gutter: stable; scroll-behavior: smooth;`，确保不足一屏与超过一屏的页面（如访客留言与岁月日志、生活相册、个人网盘之间切换，以及打开灯箱锁定 `body` 滚动时）始终保留一致的纵向滚动条槽位，消除居中书本容器的左右跳动与实际宽度偏移
- **主栏 Flex 收缩与长文本折行加固**：
  - 在 `front.css` 中为 `main.tex-paper` 补充 `min-width: 0`，避免前台主内容区在 Flex 书本容器中因内部长内容被横向撑宽
  - 为 `.secret-message` 与 `guestbook.css` 中的 `.host-content` 补充 `overflow-wrap: break-word; word-break: break-word;`，防止长链接或无空格文本破坏版面宽度

## v1.2.8（全站性能优化、Cloudflare CDN 适配与前台细节打磨）
- **首屏资源与脚本加载优化**：
  - 本地字体索引 `fonts.css` 改为 `preload` + 异步非阻塞加载（保留 `<noscript>` 兜底），彻底消除大体积字体 CSS 对首屏渲染的阻塞
  - 全局脚本 `core.js` 与单页脚本改用 `defer` 延迟执行，并收敛 `window.SY.api` 仅在后台与待办页输出，精简前台 HTML 体积
  - 为文章正文、相册封面/照片墙与导航图标图片补充 `decoding="async"` 异步解码
- **公开相册图片直链加速与后端 I/O 减负**：
  - 新增 `Storage::publicDirectUrl()`、`S3Driver::publicDirectUrl()` 与 `Album::photoUrl()`，公开相册封面、照片墙与灯箱大图直接输出本机 `/uploads/...` 或 S3/R2 `public_url` 静态直链，跳过 PHP `302` 中转并发消耗（私有/加密内容与隐藏照片仍严格走鉴权输出）；相册列表批量预加载封面照片，消除逐册回查
  - `/favicon.svg`、`/robots.txt`、`/sitemap.xml`、`/sy-rewrite-test`、`/cron/backup` 及无会话 Cookie 的公开媒体直访自动跳过 `Session::start()`，避免下发 `Set-Cookie` 与禁缓存头，便于 Cloudflare 边缘缓存
  - `App::selfHeal()` 中的 `ensureProtectedDirs()` 改为按版本号一次性校验写入，消除每次请求的重复磁盘目录巡检开销
  - `.htaccess` 与 `nginx.conf.example` 补充源站 Referer 防盗链注释参考规则
- **前台页面元素细节打磨**：
  - **生活相册**：修复移动端 `--card-rot` 与 `0.4deg` 乘法单位冲突导致的倾斜规则失效问题，清理旧版 `column-count` 冗余样式并微调加密信封卡片比例
  - **常用导航**：为带站徽 `img.site-favicon` 的卡片增加 `.has-favicon` 保护，避免悬停时深红底色吞没暗色透明图标；为悬停弹出印章预留右侧标题间距并在触屏设备隐藏悬停印章
  - **岁月日志**：移除往年文章标题的行内颜色覆盖，改用 `.is-archived` 类恢复悬停朱砂高亮，并将弱对比度年份辅助色统一提升至 `--text-hint`
  - **相册详情**：利用已记录的宽高比为 `.photo-frame-img` 注入精确 `aspect-ratio`（`.has-ratio`），彻底消除瀑布/网格图加载过程中的高度跳动
  - **书脊与顶栏**：限制移动端居中标题最大宽度防窄屏溢出碰撞，并为已登录态「主」字印章增加实底朱砂印状态区分

## v1.2.7（登录弹窗人机验证外框对齐与移动端适配优化）
- **Turnstile 外框与设计边框重合**：
  - 登录弹窗改用 Cloudflare Turnstile 官方响应式 `size: 'flexible'` 模式（`100% × 65px`），与上方用户名/密码输入框保持完全同宽；通过 `.login-turnstile-box::after` 在外圈 `inset: 0` 叠绘 `1px solid var(--line-color)` 宣纸边框，消除双层线框与多余内边距间隙，并补充加载态（`is-loading`）与异常态（`is-error`）提示样式
- **手机、平板与横屏显示优化**：
  - `desiredTsSize()` 改为按容器实际渲染宽度（`< 300px` 才切换 `compact`）决定组件尺寸，并支持横竖屏切换（`resize`）时自动重渲染适配
  - 调整 `<= 480px` 手机端弹窗内边距，使 `360px`、`375px` 等主流手机屏幕均可舒适展示 `65px` 单行横条；优化 `481px ~ 900px` 平板端宽度与触控按钮高度，并为登录/解锁弹窗增加 `max-height: calc(100dvh - 24px)` 滚动防裁切

## v1.2.6（备份还原页结构重构与异常引导优化）
- **「自动备份」卡片布局与信息分层重构**：
  - 将「远程备份路径」与「备份内容」拆为上下独立两排（路径单独成行，备份内容改用三栏等宽卡片式选项 `.backup-content-grid`），消除原本左右两栏高度严重不对称的留白
  - 去掉第一张卡片底部的悬浮阴影条（`.settings-save-bar`），改用与卡片融为一体的虚线底栏 `.backup-card-foot`
  - 修复说明文案中直接外露的 Markdown 反引号 `` `-uploads.zip` ``，改为统一徽章 `<span class="path-badge">-uploads.zip</span>`；默认只展示「自动备份预览」与「计划任务触发网址」，将格式、跨库迁移与密钥重加密原理收纳至默认折叠的 `<details>`
- **异常状态强提醒与快捷引导**：
  - 未绑定有效存储或最近一次备份失败时，「备份将存入」状态条自动切换为醒目红色警示样式（`.backup-dest-bar.is-warn`），并提供一键直达「存储设置 → 存放目录」对应绑定卡片的 `jumpToBackupStorage()` 快捷按钮
  - 将「上次备份时间与状态」及「保留上限」移至「远程备份列表」标题栏右侧以徽章展示；优化失败记录行展示并附带「去配置」入口，表格外层增加 `max-height: 360px` 内部滚动（sticky 表头）
- **还原高危提示与导出按钮对齐**：
  - 为「从本地文件还原」补充朱砂左侧强调线与「高危操作 · 覆盖现有数据」警示标签，为「仅兼容旧版备份」折叠行补充箭头图标
  - 使用语义化弹性布局（`.backup-export-row` / `.backup-export-info`）固定「导出全部文章为 Markdown」按钮在卡片右侧垂直居中对齐

## v1.2.5（后台 UI 规范统一与页面细节打磨）
- **跨页面表单与弹窗规范统一**：
  - 筛选下拉框（`.sy-select`）取消随选中文字伸缩，改为三档固定宽度（短筛 `116px` / 中筛 `148px` / 宽筛 `188px`），移除留言管理与照片管理中突兀的 `.sy-select-wide` 差异；超长文本在触发按钮内单行省略并保留完整 `title` 提示，展开菜单仍完整展示选项文字
  - 统一后台控件基准高度（常规表单控件/按钮 `38px`、工具栏筛选与搜索框 `36px`、行内操作小按钮 `28px`），修复设置页选目录、编辑页时间行、上传/导入弹窗顶部栏等同排高低错位问题
  - 统一全后台弹窗头部（`.modal-head`）与底部操作区（`.modal-foot`），补全留言管理删除按钮图标，统一四处分类 Tab 表头命名与批量删除图标，抽离相册与网盘重复的 `.storage-pick-*` / `.sp-*` 样式至 `admin.css`，替换 `settings.php` 中未编译的间距工具类
- **单页布局与体验优化**：
  - **管理仪表盘**：页头字号与边距对齐 `.admin-page-head`，快捷入口卡改用宣纸暖底虚线样式与数据统计卡形成层级区分，4 列切 2 列断点提前至 `1080px`，加宽最近文章分类列防撑偏
  - **留言管理**：将「开启/未开启邮件通知」徽章移至主标题旁，保持副标题纯文本单行高度，使页头底部分隔线及 `.tab-bar` 高度与其他管理页完全齐平；卡片头部改为双行结构（主行「复选框 + 作者 + 身份/悄悄话徽章 + 右侧状态标签」，次行「时间 · IP · 邮箱 · 来源链接」）
  - **网盘管理**：文件列表工具栏新增「文件类型」筛选（全部 / 图片 / 音视频 / 文档 / 压缩包）；精简 9 列表格为 7 列（合并「大小与下载」「存储与时间」双行展示列，表头简写「权限」）
  - **导航管理**：好站列表网址列限制最大宽度并单行省略截断（悬浮显示完整链接），避免长 URL 撑高表格行
  - **系统设置**：优化 6 个主 Tab 在 `768px~1040px` 屏幕下的横向间距；合并安全设置 Tab 中 Turnstile 与会话安全的双粘性保存条为单一底栏；美化本地还原文件选择控件
  - **文章与相册**：固定文章列表三筛选框宽度防折行，优化编辑页窄屏吸顶顶栏紧凑度；相册卡片网格调整为 `minmax(285px, 1fr)` 并统一使用 `.btn-sm`

## v1.2.4（AI 写作助手 4 合 1 重构、长线便携与全站精简加固）
- **写文章页 AI 写作助手重构（拟纲续写 / 润色改写 / 整理排版 / 提要摘签）**：
  - 新增「拟纲续写」模式：支持拟定写作提纲、光标处上下文续写（截取前 1500 字 / 后 600 字，仅生成接续段落不覆盖原稿）与按提纲扩写，约束个人随笔平实口吻、禁用常见 AI 套话
  - 合并原全文润色与选段改写为统一「润色改写」：无划词时自动识别光标所在自然段（短文自动回退全文）并支持一键切换全文；新增高频改写预设胶囊、「插在原文下方」对照应用与右上角「撤回」上次应用快照
  - 强化「整理排版」防破坏保护：`AiClient::protectMarkdownTokens()` / `restoreMarkdownTokens()` 优先抽离代码块、行内代码、图片、链接与 HTML 媒体标签替换为 `[[SY_TOKEN_N]]`（兼容恢复误转全角括号），并在丢失时告警提示
  - 升级「提要摘签」：`Post::topTags()` 统计全站常用标签对齐词库防碎片化，面板支持徽章点选切换「已有 / 新词」后一键填入并展开文章设置抽屉
- **长线数据便携与生产加固**：
  - 新增后台「一键导出全部文章为 Markdown（ZIP）」：`YYYY/YYYY-MM-DD-标题.md` 附带标准 YAML FrontMatter（缺 `ZipArchive` 自动退化为单文件 `.md` 下载）
  - 彻底移除安装向导「插入示例数据」复选框与 `DemoData`，占位图迁移至 `assets/images/placeholder.svg`
  - 加固 `App::installed()` 与 `Installer::run()`（只要 `config.php` 或 `install.lock` 存在即锁定安装）；`App::initErrors()` 为 `/api/*` 与 JSON 请求返回标准 `500` JSON 异常响应
  - 全站清理零引用 PHP 方法、JS 重复/死函数与未使用 CSS 选择器（完整保留 `assets/fonts/` 全部 594 个字体文件）；`.htaccess` 与 `nginx.conf.example` 补充拦截 `docs/`、`CHANGELOG.md`、`LICENSE` 及根目录 `*.zip`

## v1.2.3（无损迁移、真实 IP 识别与交互稳定性修复）
- **全量无损备份与跨实例还原**：新增 `Secret::decryptWithKey()`，备份元数据自动携带可迁移源 `app_key`；重装或跨站还原时自动将 `storages.config`（OpenList / S3 密钥）与 `settings`（SMTP 密码、Turnstile Secret、AI API Key）密文用新站点密钥透明重加密入库并刷新驱动/设置缓存（同时支持老备份选填旧 `app_key` 兼容）
- **真实访客 IP 与反代协议兼容**：`Request::ip()` 默认自动信任本机回环（`127.0.0.1`、`::1`）与内网反代网关，并兼容 `CF-Connecting-IP`、`True-Client-IP`、`EO-Connecting-IP`、`Ali-CDN-Real-IP`、`X-Real-IP` 及 `X-Forwarded-For` 多级代理剥离（公网直连仍禁止伪造请求头），后台留言与 IP 拉黑同步生效
- **访客悄悄话布局保持**：勾选「悄悄话」不再拉伸邮箱输入框宽度、不再更改下划线样式，仅保留必填属性与提交校验提示，开启算术验证时整行排版稳定不折行
- **后台设置原地测试与子页签记忆**：存储「测试连接」改为在卡片原地更新状态与提示，彻底移除页面刷新跳转；修复切换/刷新丢失 `#tab-storage:subtab-media` 二级子页签的问题；后台所有非提交型 `<button>` 统一补齐 `type="button"`
- **网盘收录时间格式优化**：`Lunar::formatCnWithSolar()` 统一输出如 `丙午年十月廿八（2026年12月06日）`

## v1.2.2（体验升级、邮件闭环与安全加固）
- **前台图片宣纸占位与过渡**：日志正文图片（不破坏灯箱事件）、相册列表封面与相册详情照片网格增加宣纸暖米底微光加载占位与淡雅水印，已缓存图片直显免闪烁
- **网盘真实农历展示**：新增 `Lunar::formatCnWithSolar()`，网盘详情页与文章引用卡片悬浮预览统一展示真实农历（含闰月干支）与阳历对照，如 `农历丙午年十月廿八（2026-12-06）`
- **后台网盘同合集折叠收纳**：按「同分类 + 同合集」聚合分页（每页 30 个展示单元，SQLite / MySQL 双端兼容），多文件合集默认折叠并支持单独/全部展开收起，折叠状态下同步统计并支持批量勾选移动/删除
- **从存储选择列表升级**：网盘与相册上传弹窗均精简名称表头、新增「类型」列，支持点击表头（名称、类型、大小、修改时间）升降序排序并保留已选勾选状态
- **留言与邮件通知闭环**：
  - 评论设置「发送测试邮件」支持直接读取弹窗未保存的表单临时参数测试（`smtp_pass` 留空自动回退数据库已存密码），提示更明确
  - 留言管理移除对 `is_admin = 0` 的错误过滤，管理员主留言正常展示并标注「博主」徽章、隐藏无意义的垃圾/拉黑按钮
  - 访客勾选「悄悄话」时前后端双端强制校验邮箱，博主前台/后台回信后自动通过 `fastcgi_finish_request()` 异步寄送含「访客原留言 + 博主回复」对照的**古典宣纸风 multipart/alternative HTML 邮件**（同时统一美化测试信与新留言通知信）
- **密卷启封口令友好提示**：密码验证失败及限流改为返回 HTTP 200 JSON 并直接在弹窗内联红字提示，避免虚拟主机 403/404 劫持报错
- **AI 写作助手与存储设置易用性**：支持 Google Gemini / Cloudflare Workers AI / OpenAI 兼容接口一键自动拉取可用模型列表（并发释放 Session 锁与 SSRF 公网校验）；存储实例统一默认根目录 `/`，切换目标存储自动重置 `/` 且浏览失效目录时自动回退 `/`
- **安全与虚拟主机适配延续优化**：敏感目录与配置/数据库防直连规则、移除访客路径同步 `Backup::tick()` 并支持 `-uploads.zip` 附件备份还原、`login_attempts` 字段扩容及解锁后清理计数、外部 HTTP 请求公网/私网地址与协议收紧

## v1.2.1（审计修复）
- P0：文章列表附件弹窗接入真实接口；封堵评论接口 id=0 后门；首页农历改由服务器输出；相册默认标题
- P1：样式加载顺序（Preflight 提前、工具类最后）；补全正文 Markdown 排版；文章配图不再倾斜
- P2：相册封面 N+1 查询；后台侧栏未读数移出模板；删除 Phosphor.woff、演示图片、空的 nav.pre.js
- P3：提示文字对比度、楷体回退；合并重复纹理/字体/文件浏览器/弹窗样式，删除空页面样式
- 字体文件（assets/fonts/）全部保留未改动

## v1.2.0（可选伪静态）
- 系统设置 → 基础设置新增「网址格式」：参数网址（默认）/ 伪静态网址；开启前自动检测，检测不通过不开启
- 伪静态网址：/posts、/posts/分类、/post/12.html、/archive、/albums、/albums/分类、/album/标识.html、/drive、/file/35.html、/file/35/download、/guestbook、/nav、/todo，翻页 /posts/page/2；后台与图片附件网址不变
- 两种网址都能打开，内容页会自动 301 跳到当前格式
- 删除「网址格式」页签；.htaccess / nginx 示例补回伪静态规则

## v1.1.2
- 修复：相册管理保存 / 删除 / 上传后总是跳回「相册分类」页签（看起来像操作没生效），现在停留在当前页签；页签写入网址，刷新不丢
- 修复：相册封面图网址参数错误（s= 应为 size=），封面显示为原图或不显示
- 修复：上传照片完成后自动打开该相册的照片管理
- 新增：相册「排序」字段（同月份相册的前台顺序）
- 系统设置删除「评论设置」页签，改到「留言管理 → 评论设置」弹窗；修复系统设置页结构错位（备份页重复、部分页签在主区域外）

## v1.1.1（第 2 轮测试反馈）
- 修复：本机存储下，目录选择器新建文件夹后列表里看不到（新建后停留在当前目录并刷新、高亮新文件夹；禁用浏览缓存）
- 相册管理恢复原稿逻辑：「相册管理」状态 + 分类（+年度）筛选、每页 12 个；「照片管理」分类 → 相册两级筛选，可看整个分类的照片，分页 60 张；默认打开「相册分类」页签
- 相册弹窗「相册子目录」增加目录选择器（以所属分类目录为起点）；上传照片先选分类再选相册；批量移动按分类分组
- 网盘详情页按新稿重做：书册案台、文件规格 / 收录时间 / 取阅次数、取阅典籍 / 展卷预览、内容提要、读者留笺、全屏阅览室（图片 / 视频 / 音频 / PDF / 文本）
- 网盘文件、导航站点不再单独设置权限，统一跟随所属分类

## v1.1.0（网址改为参数式，方案 C）
- 前台网址：/?s=posts、/?s=posts&cat=essay、/?p=12、/?a=相册标识、/?f=35（&dl=1 下载）、/?s=guestbook 等
- 后台独立入口 admin.php：/admin.php?m=posts、/admin.php?m=albums&tab=photo&album=8；后台接口 /admin.php?api=xxx
- 不再需要伪静态 / PATH_INFO，任何服务器都能用；删除「永久链接」设置，改为「网址格式」说明表
- 后台页面与接口只能从 admin.php 访问；旧版网址（?r=/xxx、/index.php/xxx、/post/1 等）自动 301 跳转到新网址
- 照片尺寸参数由 s 改为 size（避免和栏目参数冲突）

## v1.0.4（网址系统按 Typecho 重做）
- 永久链接设置：地址重写三选一（启用 / PATH_INFO / 兼容模式），检测不过可选择「仍然启用」
- 可自定义：文章路径、相册路径、日志分类路径、相册分类路径、栏目页 .html 后缀
- 分类改为独立网址（如 /category/essay、/albums/travel），不再是 ?cat=
- 网址解析改为直接读取浏览器地址（不依赖 PATH_INFO），修正部分 Nginx 下根目录识别错误
- 首次访问自动检测服务器是否支持伪静态并自动开启
- 旧网址（含 ?r=、?cat=、旧规则）全部 301 跳转到新网址，不会失效

## v1.0.3
- 修复：除首页外其他页面打不开（默认网址改回 /index.php?r=/xxx，任何服务器都能用；PATH_INFO 与伪静态改为系统设置中可选）

## v1.0.2（第 1 轮测试反馈）
- 新增：系统设置 →「永久链接」（参考 Typecho）：伪静态开关（启用前自动检测）、文章网址规则（5 种预设 + 自定义）；旧网址自动 301 跳转；安装页不再设置网址格式
- 修复：前台网盘详情页报错（模板变量与系统内部变量同名冲突）
- 修复：照片 / 附件图片不显示（缩略图放在 .thumbs 隐藏目录被服务器拦截；uploads/.htaccess 的 Options 指令在部分主机导致 500；图片类型识别不依赖 fileinfo 扩展）
- 修复：文章附件插入——图片插成图片、其他文件插成下载链接，插入到光标位置，上传后自动插入；保存后再编辑能读出已有附件
- 修复：相册「非加密」时仍显示密码框（隐藏样式被覆盖）
- 新增：相册分类存储路径目录选择器；相册封面选择器（本相册照片 / 网盘图片）
- 新增：相册管理多条件筛选（年度↔月份联动、分类、权限、照片数、关键词、排序，记住上次条件）；照片管理按年度 / 分类 / 关键词快速定位相册
- 调整：网盘上传不再单独设权限，继承所属分类
- 调整：相册 / 网盘 / 导航 / 归档 / 访客留言页眉副标题改为英文，去掉统计数字；「鸿雁传书」改名「访客留言」，留言框改为信笺样式
- 调整：日志详情天气、心情移到信息行最右侧；引用文字不再首字放大
- 删除：相册管理中重复的「新建相册」按钮

## v1.0.1
- 修复：点击「主」字印章没有弹出登录框（脚本中一处代码损坏导致整个脚本无法运行）
- 修复：保存加密文章时的同类代码损坏
- 登录改为「用户名 + 密码」验证
- 安装页恢复为居中卡片样式（宽 760px）
- 样式、脚本地址带版本号，升级后浏览器不会继续用旧文件

## v1.0.0
- 第 6 阶段：常用导航（自动抓取网站图标）、我的待办（四象限实时保存、拖动换象限、番茄钟专注/休息循环）、仪表盘实时统计、备份还原（定时远程备份、跨数据库还原）、新留言邮件通知
- 第 5 阶段：存储系统（本机 / OpenList / S3 兼容，自实现 SigV4）、相册（批量上传、缩略图、EXIF、加密）、网盘（分片直传、在线预览）、文章附件
- 第 4 阶段：评论、留言板（悄悄话）、留言管理、防垃圾、记住登录与会话超时
- 第 3 阶段：文章模块（Markdown / 富文本、定时发布、加密、置顶、分类、搜索、归档）、基础设置
- 第 2 阶段：核心框架、MySQL / SQLite、安装向导、服务器端登录
- 第 1 阶段：样式统一、字体图标本地化、Tailwind 本地编译
