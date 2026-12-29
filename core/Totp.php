<?php
declare(strict_types=1);
/**
 * 零外部依赖 RFC 6238 TOTP 双因素认证（兼容 Google Authenticator / 1Password / Bitwarden / Authy）
 * 同时支持 8 组一次性恢复码（仅存 password_hash 摘要，验证一次即作废）
 */
final class Totp
{
    private const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
    private const RECOVERY_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    /** Base32 编码（RFC 4648，无填充） */
    public static function base32Encode(string $data): string
    {
        if ($data === '') {
            return '';
        }
        $bits = '';
        $len = strlen($data);
        for ($i = 0; $i < $len; $i++) {
            $bits .= str_pad(decbin(ord($data[$i])), 8, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 5) as $chunk) {
            if (strlen($chunk) < 5) {
                $chunk = str_pad($chunk, 5, '0', STR_PAD_RIGHT);
            }
            $out .= self::ALPHABET[bindec($chunk)];
        }
        return $out;
    }

    /** Base32 解码（忽略空格、连字符与大小写） */
    public static function base32Decode(string $encoded): string
    {
        $clean = strtoupper((string) preg_replace('/[\s\-=]+/', '', $encoded));
        if ($clean === '') {
            return '';
        }
        $bits = '';
        $len = strlen($clean);
        for ($i = 0; $i < $len; $i++) {
            $pos = strpos(self::ALPHABET, $clean[$i]);
            if ($pos === false) {
                throw new InvalidArgumentException('Base32 密钥包含非法字符');
            }
            $bits .= str_pad(decbin($pos), 5, '0', STR_PAD_LEFT);
        }
        $out = '';
        foreach (str_split($bits, 8) as $byte) {
            if (strlen($byte) === 8) {
                $out .= chr(bindec($byte));
            }
        }
        return $out;
    }

    /** 生成 160-bit 随机密钥（Base32，32 字符） */
    public static function generateSecret(int $bytes = 20): string
    {
        return self::base32Encode(random_bytes(max(16, $bytes)));
    }

    /** 计算指定时间戳的 TOTP 动态码（默认 HMAC-SHA1 / 30 秒周期 / 6 位数字） */
    public static function code(string $secret, ?int $timestamp = null, int $period = 30, int $digits = 6, string $algo = 'sha1'): string
    {
        $key = self::base32Decode($secret);
        if ($key === '') {
            return '';
        }
        $ts = $timestamp ?? time();
        $counter = (int) floor($ts / max(1, $period));
        $hi = PHP_INT_SIZE >= 8 ? (($counter >> 32) & 0xFFFFFFFF) : (int) floor($counter / 4294967296);
        $lo = (int) ($counter - ((float) $hi * 4294967296));
        $binCounter = pack('NN', $hi, $lo);
        $hash = hash_hmac($algo, $binCounter, $key, true);
        $offset = ord($hash[strlen($hash) - 1]) & 0x0F;
        $value = (
            ((ord($hash[$offset]) & 0x7F) << 24)
            | ((ord($hash[$offset + 1]) & 0xFF) << 16)
            | ((ord($hash[$offset + 2]) & 0xFF) << 8)
            | (ord($hash[$offset + 3]) & 0xFF)
        );
        $mod = (int) (10 ** $digits);
        return str_pad((string) ($value % $mod), $digits, '0', STR_PAD_LEFT);
    }

    /** 校验 6 位动态码并返回命中的时间步（未命中返回 null；防 RFC 6238 §5.2 重放） */
    public static function verifyStep(string $secret, string $input, int $window = 1, ?int $timestamp = null, int $period = 30, int $digits = 6): ?int
    {
        $code = (string) preg_replace('/\s+/', '', $input);
        if (!preg_match('/^\d{' . $digits . '}$/', $code)) {
            return null;
        }
        $ts = $timestamp ?? time();
        $step = (int) floor($ts / max(1, $period));
        $matchedStep = null;
        for ($i = -$window; $i <= $window; $i++) {
            $candStep = $step + $i;
            $cand = self::code($secret, $candStep * $period, $period, $digits);
            if ($cand !== '' && hash_equals($cand, $code)) {
                $matchedStep = $candStep;
            }
        }
        return $matchedStep;
    }

    /** 校验 6 位动态码（允许前后 $window 个时间步漂移，恒定时间比较） */
    public static function verify(string $secret, string $input, int $window = 1, ?int $timestamp = null, int $period = 30, int $digits = 6): bool
    {
        return self::verifyStep($secret, $input, $window, $timestamp, $period, $digits) !== null;
    }

    /** 构造标准 otpauth://totp/... URI */
    public static function otpauthUri(string $secret, string $account, string $issuer = '岁月博客'): string
    {
        $safeIssuer = trim($issuer) !== '' ? trim($issuer) : 'SuiyueBlog';
        $safeAcc = trim($account) !== '' ? trim($account) : 'admin';
        $label = rawurlencode($safeIssuer . ':' . $safeAcc);
        $qs = http_build_query([
            'secret'    => strtoupper($secret),
            'issuer'    => $safeIssuer,
            'algorithm' => 'SHA1',
            'digits'    => 6,
            'period'    => 30,
        ], '', '&', PHP_QUERY_RFC3986);
        return "otpauth://totp/{$label}?{$qs}";
    }

    /** 生成 N 组一次性恢复码（形如 XXXX-XXXX，去除易混淆字符 0/O/1/I） */
    public static function generateRecoveryCodes(int $count = 8): array
    {
        $chars = self::RECOVERY_CHARS;
        $maxIdx = strlen($chars) - 1;
        $codes = [];
        for ($i = 0; $i < $count; $i++) {
            $part1 = '';
            $part2 = '';
            for ($j = 0; $j < 4; $j++) {
                $part1 .= $chars[random_int(0, $maxIdx)];
                $part2 .= $chars[random_int(0, $maxIdx)];
            }
            $codes[] = $part1 . '-' . $part2;
        }
        return $codes;
    }

    /** 哈希一组恢复码以便安全存储 */
    public static function hashRecoveryCodes(array $plainCodes): array
    {
        $hashes = [];
        foreach ($plainCodes as $code) {
            $norm = self::normalizeRecoveryCode((string) $code);
            if ($norm !== '') {
                $hashes[] = password_hash($norm, PASSWORD_DEFAULT);
            }
        }
        return $hashes;
    }

    /** 归一化恢复码（去横杠/空格并转大写） */
    public static function normalizeRecoveryCode(string $input): string
    {
        return strtoupper((string) preg_replace('/[^A-Za-z0-9]/', '', $input));
    }

    /** 校验一次性恢复码；命中返回索引，否则返回 null */
    public static function matchRecoveryCode(string $input, array $hashedCodes): ?int
    {
        $norm = self::normalizeRecoveryCode($input);
        if (strlen($norm) !== 8) {
            return null;
        }
        foreach ($hashedCodes as $idx => $hash) {
            if (is_string($hash) && $hash !== '' && password_verify($norm, $hash)) {
                return (int) $idx;
            }
        }
        return null;
    }
}
