<?php
final class FrontController
{
    /** 页面元信息：模板名 => [标题, 侧栏高亮项, 是否有专属样式, 是否有专属脚本(pre/post)] */
    public static function meta(): array
    {
        $meta = require SY_ROOT . '/app/pages.php';
        $map = [
            'posts'      => 'posts',
            'post'       => 'posts',
            'archive'    => 'archive',
            'albums'     => 'albums',
            'album'      => 'albums',
            'drive'      => 'drive',
            'drive-file' => 'drive',
            'guestbook'  => 'guestbook',
            'nav'        => 'nav',
            'todo'       => 'todo',
        ];
        foreach ($map as $pageKey => $modKey) {
            if (isset($meta[$pageKey])) {
                $meta[$pageKey]['title'] = Settings::moduleName($modKey);
            }
        }
        return $meta;
    }
}
