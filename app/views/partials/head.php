<?php
/**
 * <head> 公共部分
 * 资源网址带上版本号，升级后浏览器会重新下载，不会用到旧缓存
 * @var string $title
 * @var string $page
 * @var array  $meta
 * @var bool   $isAdminLayout
 */
$seo = Seo::headMeta(get_defined_vars());
$fontMode = (string) setting('font_mode', 'local');
?>
<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title><?= e($title) ?></title>
<link rel="icon" type="image/svg+xml" href="<?= e(Seo::faviconUrl()) ?>">
<?php if (!$isAdminLayout): ?><link rel="alternate" type="application/rss+xml" title="<?= e(setting('blog_title', '岁月博客')) ?> RSS" href="<?= e(Seo::absUrl(url('feed'))) ?>">
<?php endif; ?>
<?php if ($seo['noindex']): ?><meta name="robots" content="noindex, nofollow">
<?php endif; ?>
<?php if ($seo['description'] !== ''): ?><meta name="description" content="<?= e($seo['description']) ?>">
<?php endif; ?>
<?php if ($seo['keywords'] !== ''): ?><meta name="keywords" content="<?= e($seo['keywords']) ?>">
<?php endif; ?>
<?php if ($seo['canonical'] !== ''): ?><link rel="canonical" href="<?= e($seo['canonical']) ?>">
<?php endif; ?>
<?php if (!empty($seo['og'])): ?>
<meta property="og:site_name" content="<?= e($seo['og']['site_name']) ?>">
<meta property="og:type" content="<?= e($seo['og']['type']) ?>">
<meta property="og:title" content="<?= e($seo['og']['title']) ?>">
<?php if ($seo['og']['description'] !== ''): ?><meta property="og:description" content="<?= e($seo['og']['description']) ?>">
<?php endif; ?>
<?php if ($seo['og']['url'] !== ''): ?><meta property="og:url" content="<?= e($seo['og']['url']) ?>">
<?php endif; ?>
<?php if ($seo['og']['image'] !== ''): ?><meta property="og:image" content="<?= e($seo['og']['image']) ?>">
<?php endif; ?>
<meta property="og:locale" content="<?= e($seo['og']['locale']) ?>">
<?php endif; ?>
<?php if (!empty($seo['twitter'])): ?>
<meta name="twitter:card" content="<?= e($seo['twitter']['card']) ?>">
<meta name="twitter:title" content="<?= e($seo['twitter']['title']) ?>">
<?php if ($seo['twitter']['description'] !== ''): ?><meta name="twitter:description" content="<?= e($seo['twitter']['description']) ?>">
<?php endif; ?>
<?php if ($seo['twitter']['image'] !== ''): ?><meta name="twitter:image" content="<?= e($seo['twitter']['image']) ?>">
<?php endif; ?>
<?php endif; ?>
<?php if (!empty($seo['json_ld'])): ?>
<?php foreach ($seo['json_ld'] as $ldBlock): ?>
<script type="application/ld+json" nonce="<?= e(App::cspNonce()) ?>"><?= json_encode($ldBlock, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
<?php endforeach; ?>
<?php endif; ?>
<meta name="csrf-token" content="<?= e(session_status() === PHP_SESSION_ACTIVE ? csrf_token() : '') ?>">
<style>html,body{margin:0;background:#cfc6b5;color:#2c2c2c}a{color:inherit;text-decoration:none}.hidden{display:none}.skip-link{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.tex-paper{background:#f7f1e3}.tex-spine{background:#2c2a29;color:#dcd3b2}@media(max-width:767px){:where(.-translate-x-full){position:fixed;top:0;bottom:0;left:0;width:240px;transform:translateX(-100%)}}</style>
<?php if (!$isAdminLayout): ?>
<style media="(min-width: 769px)">
/* 换页视图过渡：开启后，前台页面之间切换（如侧边栏频道链接）由浏览器做平滑处理，
   而不是整页硬切换闪烁；不支持的浏览器会自动忽略，等同于原来的效果，没有兼容风险。 */
@view-transition { navigation: auto; }
/* 侧边栏在换页时保持“同一个元素”，不参与淡入淡出，视觉上保持原地不动 */
#sidebar { view-transition-name: sy-sidebar; }
::view-transition-old(sy-sidebar),
::view-transition-new(sy-sidebar) { animation: none; mix-blend-mode: normal; }
/* 其余内容区仍使用默认的淡入淡出过渡，但缩短时长，避免显得拖沓 */
::view-transition-old(root),
::view-transition-new(root) { animation-duration: 0.15s; }
</style>
<?php endif; ?>
<link rel="stylesheet" href="<?= e(asset_url('css/' . ($isAdminLayout ? 'admin' : 'front') . '.bundle.css')) ?>" fetchpriority="high">
<link rel="preload" as="font" type="font/woff2" href="<?= SY_A ?>icons/Phosphor.woff2" crossorigin>
<?php if (!$isAdminLayout && ($page ?? '') === 'todo'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/todo.min.css')) ?>">
<?php elseif (!$isAdminLayout && ($page ?? '') === 'drive-file'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/drive-file.min.css')) ?>">
<?php elseif ($isAdminLayout && ($page ?? '') === 'admin/post-edit'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/post-edit.min.css')) ?>">
<?php endif; ?>
<?php if ($fontMode === 'local'): ?>
<link rel="preload" as="font" type="font/woff2" href="<?= SY_A ?>fonts/ma-shan-zheng-400.woff2" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="<?= SY_A ?>fonts/noto-serif-sc-400-p1.woff2" crossorigin>
<link rel="stylesheet" href="<?= e(asset_url('fonts/fonts.css')) ?>">
<?php elseif ($fontMode === 'cdn' && setting('font_cdn')): ?>
<link rel="stylesheet" href="<?= e(setting('font_cdn')) ?>">
<?php endif; ?>
</head>
