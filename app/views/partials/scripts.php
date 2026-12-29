<?php
/**
 * 页面底部脚本
 * @var string $page
 * @var array  $meta
 */
$turnstileCfg = Auth::turnstileConfig();
$sy = [
    'assets'    => SY_A,
    'csrf'      => session_status() === PHP_SESSION_ACTIVE ? csrf_token() : '',
    'admin'     => is_admin(),
    'login'     => isset($_GET['login']),
    'turnstile' => [
        'active'  => $turnstileCfg['active'],
        'siteKey' => $turnstileCfg['active'] ? $turnstileCfg['site_key'] : '',
    ],
    'urls'      => [
        'home'    => url('home'),
        'csrf'    => url('api.csrf'),
        'login'   => url('api.login'),
        'logout'  => url('api.logout'),
        'admin'   => url('admin/dashboard'),
        'postNew' => url('admin/post-edit'),
        'comment' => url('api.comment'),
    ],
];
if (is_admin() && (!empty($isAdminLayout) || ($page ?? '') === 'todo')) {
    $sy['maxUpload'] = Upload::maxBytes();
    $sy['api'] = [
        'postSave'         => url('api.post.save'),
        'postPreview'      => url('api.post.preview'),
        'postMedia'        => url('api.post.media'),
        'aiAssist'         => url('api.ai.assist'),
        'postDelete'       => url('api.post.delete'),
        'postPin'          => url('api.post.pin'),
        'postMove'         => url('api.post.move'),
        'catSave'          => url('api.postcat.save'),
        'catDelete'        => url('api.postcat.delete'),
        'settingsSave'     => url('api.settings.save'),
        'settingsFontTest' => url('api.settings.fonttest'),
        'settingsPassword' => url('api.settings.password'),
        'totpSetup'        => url('api.settings.totp.setup'),
        'totpEnable'       => url('api.settings.totp.enable'),
        'totpDisable'      => url('api.settings.totp.disable'),
        'totpRecovery'     => url('api.settings.totp.recovery'),
        'sessionRevoke'    => url('api.settings.session.revoke'),
        'aiTest'           => url('api.ai.test'),
        'aiModels'         => url('api.ai.models'),
        'listUrl'          => url('admin/posts'),
        'commentReply'     => url('api.comment.reply'),
        'commentBatch'     => url('api.comment.batch'),
        'commentBlock'     => url('api.comment.block'),
        'commentSettings'  => url('api.comment.settings'),
        'storageSave'      => url('api.storage.save'),
        'storageTest'      => url('api.storage.test'),
        'storageToggle'    => url('api.storage.toggle'),
        'storageDelete'    => url('api.storage.delete'),
        'storageBind'      => url('api.storage.bind'),
        'storageBrowse'    => url('api.storage.browse'),
        'storageMkdir'     => url('api.storage.mkdir'),
        'albumCatSave'     => url('api.albumcat.save'),
        'albumCatDelete'   => url('api.albumcat.delete'),
        'albumSave'        => url('api.album.save'),
        'albumDelete'      => url('api.album.delete'),
        'photoUpload'      => url('api.photo.upload'),
        'photoSave'        => url('api.photo.save'),
        'photoToggleHidden' => url('api.photo.togglehidden'),
        'photoDelete'      => url('api.photo.delete'),
        'photoMove'        => url('api.photo.move'),
        'photoCover'       => url('api.photo.cover'),
        'photoSort'        => url('api.photo.sort'),
        'albumCoverOptions' => url('api.album.coveroptions'),
        'albumImportPhoto'  => url('api.album.importphoto'),
        'driveCatSave'     => url('api.drivecat.save'),
        'driveCatDelete'   => url('api.drivecat.delete'),
        'driveUpload'      => url('api.drive.upload'),
        'driveMpInit'      => url('api.drive.mpinit'),
        'driveMpDone'      => url('api.drive.mpdone'),
        'driveMpAbort'     => url('api.drive.mpabort'),
        'driveImportFiles' => url('api.drive.importfiles'),
        'driveImportDir'   => url('api.drive.importdir'),
        'driveFileSave'    => url('api.drive.filesave'),
        'driveFileToggleHidden' => url('api.drive.filetogglehidden'),
        'driveFileDelete'  => url('api.drive.filedelete'),
        'driveFileMove'    => url('api.drive.filemove'),
        'attachList'       => url('api.attach.list'),
        'attachUpload'     => url('api.attach.upload'),
        'attachDelete'     => url('api.attach.delete'),
        'navCatSave'       => url('api.navcat.save'),
        'navCatDelete'     => url('api.navcat.delete'),
        'navSiteSave'      => url('api.nav.save'),
        'navSiteDelete'    => url('api.nav.delete'),
        'navSiteMove'      => url('api.nav.move'),
        'navSiteSort'      => url('api.nav.sort'),
        'navUrl'           => url('admin/nav'),
        'todoSave'         => url('api.todo.save'),
        'todoDelete'       => url('api.todo.delete'),
        'todoRestore'      => url('api.todo.restore'),
        'todoSort'         => url('api.todo.sort'),
        'todoReport'       => url('api.todo.report'),
        'todoExport'       => url('api.todo.export'),
        'backupSettings'   => url('api.backup.settings'),
        'backupRun'        => url('api.backup.run'),
        'backupRestore'    => url('api.backup.restore'),
        'backupDelete'     => url('api.backup.delete'),
        'backupExportMd'   => url('api.backup.exportmd'),
        'mailTest'         => url('api.mail.test'),
    ];
}
?>
<script type="application/json" id="sy-config"><?= json_encode($sy, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_HEX_TAG | JSON_HEX_AMP) ?></script>
<script src="<?= e(asset_url('js/core.js')) ?>" defer></script>
<?php if (!empty($isAdminLayout)): ?><script src="<?= e(asset_url('js/admin-core.js')) ?>" defer></script>
<?php endif; ?>
<?php if (!empty($meta['js'])): ?><script src="<?= e(asset_url('js/pages/' . $page . '.js')) ?>" defer></script>
<?php if ($page === 'admin/post-edit'): ?>
<script src="<?= e(asset_url('js/pages/admin/post-edit-toolbar.js')) ?>" defer></script>
<script src="<?= e(asset_url('js/pages/admin/post-edit-media.js')) ?>" defer></script>
<script src="<?= e(asset_url('js/pages/admin/post-edit-ai.js')) ?>" defer></script>
<?php endif; ?>
<?php endif; ?>
