<?php
/**
 * CSRF 防护：所有 POST 请求都必须带上令牌
 * 表单用 csrf_field()，异步请求放在请求头 X-CSRF-Token
 */
final class Csrf
{
    /** @var string 会话锁释放后的只读缓存，避免后台 GET 页面释放锁后丢失表单/前端令牌 */
    private static $cached = '';

    public static function token(): string
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            if (empty($_SESSION['_csrf']) || !is_string($_SESSION['_csrf'])) {
                $_SESSION['_csrf'] = bin2hex(random_bytes(32));
            }
            self::$cached = $_SESSION['_csrf'];
            return self::$cached;
        }
        if (self::$cached !== '') {
            return self::$cached;
        }
        return (!empty($_SESSION['_csrf']) && is_string($_SESSION['_csrf'])) ? $_SESSION['_csrf'] : '';
    }

    public static function field(): string
    {
        return '<input type="hidden" name="_token" value="' . e(self::token()) . '">';
    }

    public static function check(): bool
    {
        $expected = self::token();
        $token = $_POST['_token'] ?? ($_SERVER['HTTP_X_CSRF_TOKEN'] ?? '');
        return $expected !== '' && is_string($token) && $token !== '' && hash_equals($expected, $token);
    }
}
