<?php
/**
 * SQLite 3.24+（单个文件，无需安装数据库服务）
 */
class SqliteDialect extends DbDialect
{
    public function name(): string
    {
        return 'sqlite';
    }

    public static function available(): bool
    {
        return extension_loaded('pdo_sqlite');
    }

    /** 相对路径一律相对网站根目录（保留 :memory: 内存库） */
    public static function resolvePath(string $file): string
    {
        if ($file === ':memory:') {
            return ':memory:';
        }
        if ($file === '') {
            $file = 'data/blog.db';
        }
        $isAbs = $file[0] === '/' || preg_match('#^[A-Za-z]:[\\\\/]#', $file);
        return $isAbs ? $file : SY_ROOT . '/' . ltrim($file, '/');
    }

    /** @var string 日志模式（可在 config.php db.sqlite_journal_mode 配为 DELETE 以兼容 NFS） */
    private $journalMode = 'WAL';

    public function connect(array $cfg): PDO
    {
        $jm = strtoupper(trim((string) ($cfg['sqlite_journal_mode'] ?? 'WAL')));
        if (in_array($jm, ['WAL', 'DELETE', 'TRUNCATE', 'PERSIST', 'MEMORY'], true)) {
            $this->journalMode = $jm;
        }
        $rawFile = (string) ($cfg['file'] ?? 'data/blog.db');
        if ($rawFile === ':memory:') {
            return new PDO('sqlite::memory:', null, null, [PDO::ATTR_TIMEOUT => 5]);
        }
        $path = self::resolvePath($rawFile);
        $dir = dirname($path);
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        return new PDO('sqlite:' . $path, null, null, [PDO::ATTR_TIMEOUT => 5]);
    }

    public function afterConnect(PDO $pdo): void
    {
        $pdo->exec('PRAGMA foreign_keys = ON');
        $pdo->exec('PRAGMA journal_mode = ' . $this->journalMode);
        $pdo->exec('PRAGMA synchronous = NORMAL');
        $pdo->exec('PRAGMA temp_store = MEMORY');
        $pdo->exec('PRAGMA busy_timeout = 10000');
        $pdo->exec('PRAGMA cache_size = -8000');
    }

    public function quote(string $identifier): string
    {
        return '"' . str_replace('"', '', $identifier) . '"';
    }

    public function type(string $type): string
    {
        if (starts_with($type, 'str:')) {
            return 'VARCHAR(' . (int) substr($type, 4) . ')';
        }
        switch ($type) {
            case 'pk':
                return 'INTEGER PRIMARY KEY AUTOINCREMENT';
            case 'int':
            case 'bigint':
            case 'bool':
                return 'INTEGER';
            case 'text':
            case 'longtext':
                return 'TEXT';
            case 'datetime':
                return 'DATETIME';
        }
        throw new InvalidArgumentException('未知字段类型：' . $type);
    }
}
