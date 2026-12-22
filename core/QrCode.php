<?php
declare(strict_types=1);
/**
 * 极简零依赖 QR Code SVG 生成器（ISO/IEC 18004，Byte 模式，ECC Level L，Version 1–10）
 * 专为后台 TOTP 2FA otpauth:// URI（通常 80–160 字节）生成本地矢量二维码，不依赖任何外网服务
 */
final class QrCode
{
    /** Version 1–10 ECC Level L 参数：[dataCodewords, ecCodewordsPerBlock, numBlocks, alignmentCenters] */
    private const SPECS = [
        1  => [19,  7,  1, []],
        2  => [34,  10, 1, [6, 18]],
        3  => [55,  15, 1, [6, 22]],
        4  => [80,  20, 1, [6, 26]],
        5  => [108, 26, 1, [6, 30]],
        6  => [136, 18, 2, [6, 34]],
        7  => [156, 20, 2, [6, 22, 38]],
        8  => [194, 24, 2, [6, 24, 42]],
        9  => [232, 30, 2, [6, 26, 46]],
        10 => [274, 18, 4, [6, 28, 50]],
    ];

    /** @var int[] */
    private static $exp = [];
    /** @var int[] */
    private static $log = [];

    private static function initGf(): void
    {
        if (self::$exp) {
            return;
        }
        $x = 1;
        for ($i = 0; $i < 255; $i++) {
            self::$exp[$i] = $x;
            self::$log[$x] = $i;
            $x <<= 1;
            if ($x & 0x100) {
                $x ^= 0x11D;
            }
        }
        for ($i = 255; $i < 512; $i++) {
            self::$exp[$i] = self::$exp[$i - 255];
        }
    }

    private static function gfMul(int $a, int $b): int
    {
        if ($a === 0 || $b === 0) {
            return 0;
        }
        return self::$exp[self::$log[$a] + self::$log[$b]];
    }

    private static function rsGenerator(int $degree): array
    {
        $poly = [1];
        for ($i = 0; $i < $degree; $i++) {
            $next = array_fill(0, count($poly) + 1, 0);
            $factor = self::$exp[$i];
            foreach ($poly as $j => $coef) {
                $next[$j] ^= $coef;
                $next[$j + 1] ^= self::gfMul($coef, $factor);
            }
            $poly = $next;
        }
        return $poly;
    }

    private static function rsRemainder(array $data, int $ecCount): array
    {
        $gen = self::rsGenerator($ecCount);
        $buf = array_merge($data, array_fill(0, $ecCount, 0));
        $dataLen = count($data);
        for ($i = 0; $i < $dataLen; $i++) {
            $coef = $buf[$i];
            if ($coef !== 0) {
                for ($j = 0; $j <= $ecCount; $j++) {
                    $buf[$i + $j] ^= self::gfMul($gen[$j], $coef);
                }
            }
        }
        return array_slice($buf, $dataLen);
    }

    private static function chooseVersion(int $byteLen): int
    {
        foreach (self::SPECS as $ver => $spec) {
            $headerBits = 4 + ($ver <= 9 ? 8 : 16);
            $maxBytes = intdiv($spec[0] * 8 - $headerBits, 8);
            if ($byteLen <= $maxBytes) {
                return $ver;
            }
        }
        throw new InvalidArgumentException('二维码内容过长');
    }

    /** 将字符串编码为 QR 矩阵（bool[][]） */
    public static function matrix(string $text): array
    {
        self::initGf();
        $len = strlen($text);
        $ver = self::chooseVersion($len);
        [$dataCw, $ecCw, $numBlocks, $alignPos] = self::SPECS[$ver];

        // 1. 构造位流（Byte 模式 0100）
        $bits = '0100';
        $countBits = $ver <= 9 ? 8 : 16;
        $bits .= str_pad(decbin($len), $countBits, '0', STR_PAD_LEFT);
        for ($i = 0; $i < $len; $i++) {
            $bits .= str_pad(decbin(ord($text[$i])), 8, '0', STR_PAD_LEFT);
        }
        $totalBits = $dataCw * 8;
        $bits .= str_repeat('0', min(4, $totalBits - strlen($bits)));
        if (strlen($bits) % 8 !== 0) {
            $bits .= str_repeat('0', 8 - (strlen($bits) % 8));
        }
        $cw = [];
        foreach (str_split($bits, 8) as $byte) {
            $cw[] = bindec($byte);
        }
        $padBytes = [0xEC, 0x11];
        $pIdx = 0;
        while (count($cw) < $dataCw) {
            $cw[] = $padBytes[$pIdx++ % 2];
        }

        // 2. 分块计算 Reed-Solomon ECC 并交错
        $baseBlockLen = intdiv($dataCw, $numBlocks);
        $extraBlocks = $dataCw % $numBlocks;
        $dataBlocks = [];
        $ecBlocks = [];
        $offset = 0;
        for ($b = 0; $b < $numBlocks; $b++) {
            $bLen = $baseBlockLen + ($b >= ($numBlocks - $extraBlocks) ? 1 : 0);
            $block = array_slice($cw, $offset, $bLen);
            $offset += $bLen;
            $dataBlocks[] = $block;
            $ecBlocks[] = self::rsRemainder($block, $ecCw);
        }
        $stream = [];
        $maxDataLen = $baseBlockLen + ($extraBlocks > 0 ? 1 : 0);
        for ($i = 0; $i < $maxDataLen; $i++) {
            foreach ($dataBlocks as $block) {
                if ($i < count($block)) {
                    $stream[] = $block[$i];
                }
            }
        }
        for ($i = 0; $i < $ecCw; $i++) {
            foreach ($ecBlocks as $block) {
                $stream[] = $block[$i];
            }
        }
        $bitStr = '';
        foreach ($stream as $byte) {
            $bitStr .= str_pad(decbin($byte), 8, '0', STR_PAD_LEFT);
        }

        // 3. 构建矩阵与功能图形
        $size = 17 + 4 * $ver;
        $grid = array_fill(0, $size, array_fill(0, $size, false));
        $func = array_fill(0, $size, array_fill(0, $size, false));

        $setFunc = static function (int $r, int $c, bool $dark) use (&$grid, &$func, $size): void {
            if ($r < 0 || $r >= $size || $c < 0 || $c >= $size) {
                return;
            }
            $grid[$r][$c] = $dark;
            $func[$r][$c] = true;
        };

        // 定位图形（3 个角）
        foreach ([[0, 0], [0, $size - 7], [$size - 7, 0]] as [$tr, $tc]) {
            for ($dr = -1; $dr <= 7; $dr++) {
                for ($dc = -1; $dc <= 7; $dc++) {
                    $r = $tr + $dr;
                    $c = $tc + $dc;
                    $inOuter = $dr >= 0 && $dr <= 6 && $dc >= 0 && $dc <= 6;
                    $dark = $inOuter && (
                        $dr === 0 || $dr === 6 || $dc === 0 || $dc === 6
                        || ($dr >= 2 && $dr <= 4 && $dc >= 2 && $dc <= 4)
                    );
                    $setFunc($r, $c, $dark);
                }
            }
        }

        // 对齐图形
        foreach ($alignPos as $ar) {
            foreach ($alignPos as $ac) {
                if (($ar <= 8 && $ac <= 8) || ($ar <= 8 && $ac >= $size - 9) || ($ar >= $size - 9 && $ac <= 8)) {
                    continue;
                }
                for ($dr = -2; $dr <= 2; $dr++) {
                    for ($dc = -2; $dc <= 2; $dc++) {
                        $dark = max(abs($dr), abs($dc)) !== 1;
                        $setFunc($ar + $dr, $ac + $dc, $dark);
                    }
                }
            }
        }

        // 时序图形
        for ($i = 8; $i < $size - 8; $i++) {
            $setFunc(6, $i, ($i % 2) === 0);
            $setFunc($i, 6, ($i % 2) === 0);
        }

        // 暗模块与格式信息占位
        $setFunc($size - 8, 8, true);
        for ($i = 0; $i < 9; $i++) {
            if (!$func[8][$i]) {
                $setFunc(8, $i, false);
            }
            if (!$func[$i][8]) {
                $setFunc($i, 8, false);
            }
        }
        for ($i = 0; $i < 8; $i++) {
            $setFunc(8, $size - 1 - $i, false);
            $setFunc($size - 1 - $i, 8, false);
        }

        // 版本信息占位（Version >= 7）
        if ($ver >= 7) {
            $vBits = self::versionInfoBits($ver);
            for ($i = 0; $i < 18; $i++) {
                $dark = (($vBits >> $i) & 1) === 1;
                $a = $size - 11 + ($i % 3);
                $b = intdiv($i, 3);
                $setFunc($a, $b, $dark);
                $setFunc($b, $a, $dark);
            }
        }

        // 4. 蛇形填充数据位（应用掩码 0：(r + c) % 2 === 0）
        $bitIdx = 0;
        $bitTotal = strlen($bitStr);
        $up = true;
        for ($col = $size - 1; $col > 0; $col -= 2) {
            if ($col === 6) {
                $col--;
            }
            for ($step = 0; $step < $size; $step++) {
                $r = $up ? ($size - 1 - $step) : $step;
                for ($j = 0; $j < 2; $j++) {
                    $c = $col - $j;
                    if ($func[$r][$c]) {
                        continue;
                    }
                    $dark = ($bitIdx < $bitTotal && $bitStr[$bitIdx] === '1');
                    $bitIdx++;
                    if ((($r + $c) % 2) === 0) {
                        $dark = !$dark;
                    }
                    $grid[$r][$c] = $dark;
                }
            }
            $up = !$up;
        }

        // 5. 写入 ECC-L + 掩码 0 的格式信息（15 位，BCH(15,5) + 0x5412）
        $fmt = self::formatInfoBits(0b01, 0);
        for ($i = 0; $i <= 5; $i++) {
            $grid[8][$i] = (($fmt >> $i) & 1) === 1;
        }
        $grid[8][7] = (($fmt >> 6) & 1) === 1;
        $grid[8][8] = (($fmt >> 7) & 1) === 1;
        $grid[7][8] = (($fmt >> 8) & 1) === 1;
        for ($i = 9; $i < 15; $i++) {
            $grid[14 - $i][8] = (($fmt >> $i) & 1) === 1;
        }
        for ($i = 0; $i < 8; $i++) {
            $grid[$size - 1 - $i][8] = (($fmt >> $i) & 1) === 1;
        }
        for ($i = 8; $i < 15; $i++) {
            $grid[8][$size - 15 + $i] = (($fmt >> $i) & 1) === 1;
        }

        return $grid;
    }

    private static function formatInfoBits(int $ecBits, int $mask): int
    {
        $data = ($ecBits << 3) | $mask;
        $rem = $data << 10;
        for ($i = 14; $i >= 10; $i--) {
            if (($rem >> $i) & 1) {
                $rem ^= (0x537 << ($i - 10));
            }
        }
        return (($data << 10) | $rem) ^ 0x5412;
    }

    private static function versionInfoBits(int $version): int
    {
        $rem = $version << 12;
        for ($i = 17; $i >= 12; $i--) {
            if (($rem >> $i) & 1) {
                $rem ^= (0x1F25 << ($i - 12));
            }
        }
        return ($version << 12) | $rem;
    }

    /** 输出干净的 SVG 矢量二维码 */
    public static function svg(string $text, int $quiet = 2): string
    {
        $grid = self::matrix($text);
        $size = count($grid);
        $dim = $size + $quiet * 2;
        $paths = [];
        for ($r = 0; $r < $size; $r++) {
            for ($c = 0; $c < $size; $c++) {
                if ($grid[$r][$c]) {
                    $x = $c + $quiet;
                    $y = $r + $quiet;
                    $paths[] = "M{$x},{$y}h1v1h-1z";
                }
            }
        }
        return '<?xml version="1.0" encoding="UTF-8"?>'
            . '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' . $dim . ' ' . $dim . '" width="168" height="168" shape-rendering="crispEdges">'
            . '<rect width="' . $dim . '" height="' . $dim . '" fill="#ffffff"/>'
            . '<path d="' . implode('', $paths) . '" fill="#1b1a18"/>'
            . '</svg>';
    }

    /** 输出 data:image/svg+xml;base64 URI（严格兼容 CSP img-src data:） */
    public static function dataUri(string $text): string
    {
        return 'data:image/svg+xml;base64,' . base64_encode(self::svg($text));
    }
}
