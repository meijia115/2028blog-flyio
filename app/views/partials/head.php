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
<script type="application/ld+json"><?= json_encode($ldBlock, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
<?php endforeach; ?>
<?php endif; ?>
<meta name="csrf-token" content="<?= e(session_status() === PHP_SESSION_ACTIVE ? csrf_token() : '') ?>">
<meta name="theme-color" content="#2c2a29">
<style>html,body{margin:0;background:#cfc6b5;color:#2c2c2c}a{color:inherit;text-decoration:none}.hidden{display:none}.skip-link{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}.tex-paper{background:#f7f1e3}.tex-spine{background:#2c2a29;color:#dcd3b2}@media(max-width:767px){:where(.-translate-x-full){position:fixed;top:0;bottom:0;left:0;width:240px;transform:translateX(-100%)}}</style>
<link rel="stylesheet" href="<?= e(asset_url('css/' . ($isAdminLayout ? 'admin' : 'front') . '.bundle.css')) ?>" fetchpriority="high">
<link rel="preload" as="font" type="font/woff2" href="<?= e(App::basePath() . 'assets/icons/Phosphor.woff2') ?>" crossorigin>
<?php if (!$isAdminLayout && ($page ?? '') === 'todo'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/todo.min.css')) ?>">
<?php elseif (!$isAdminLayout && ($page ?? '') === 'drive-file'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/drive-file.min.css')) ?>">
<?php elseif ($isAdminLayout && ($page ?? '') === 'admin/post-edit'): ?>
<link rel="stylesheet" href="<?= e(asset_url('css/post-edit.min.css')) ?>">
<?php endif; ?>
<?php
$rawFontCdn = rtrim(trim((string) setting('font_cdn', '')), '/');
$fontCdnCss = '';
$fontCdnOrigin = null;
if ($fontMode === 'cdn' && $rawFontCdn !== '') {
    $fontCdnCss = preg_match('/\.css(?:[?#]|$)/i', $rawFontCdn) ? $rawFontCdn : ($rawFontCdn . '/fonts.css');
    $fontCdnCss .= (strpos($fontCdnCss, '?') === false ? '?' : '&') . 'v=' . rawurlencode(SY_VERSION);
    $fontCdnOrigin = App::urlOrigin($rawFontCdn);
}
?>
<?php if ($fontMode === 'cdn' && $fontCdnCss !== '' && $fontCdnOrigin !== null): ?>
<?php $fontCdnDir = preg_replace('#/[^/]+\.css(?:[?#].*)?$#i', '', $rawFontCdn); ?>
<link rel="preconnect" href="<?= e($fontCdnOrigin) ?>" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="<?= e($fontCdnDir . '/ma-shan-zheng-400.woff2') ?>" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="<?= e($fontCdnDir . '/noto-serif-sc-400-p1.woff2') ?>" crossorigin>
<link rel="stylesheet" href="<?= e($fontCdnCss) ?>">
<?php else: ?>
<link rel="preload" as="font" type="font/woff2" href="<?= e(App::basePath() . 'assets/fonts/ma-shan-zheng-400.woff2') ?>" crossorigin>
<link rel="preload" as="font" type="font/woff2" href="<?= e(App::basePath() . 'assets/fonts/noto-serif-sc-400-p1.woff2') ?>" crossorigin>
<link rel="stylesheet" href="<?= e(asset_url('fonts/fonts.css')) ?>">
<?php endif; ?>
</head>
