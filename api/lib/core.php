<?php
declare(strict_types=1);

date_default_timezone_set('Asia/Bangkok');
$CONFIG = require __DIR__ . '/../config.php';

class ApiError extends Exception
{
    public function __construct(string $message, public int $status = 400)
    {
        parent::__construct($message);
    }
}

function fail(string $message, int $status = 400): never
{
    throw new ApiError($message, $status);
}

function db(): PDO
{
    global $CONFIG;
    static $pdo = null;
    if ($pdo === null) {
        $dsn = "pgsql:host={$CONFIG['db_host']};port={$CONFIG['db_port']};dbname={$CONFIG['db_name']}";
        $pdo = new PDO($dsn, $CONFIG['db_user'], $CONFIG['db_pass'], [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ]);
        $pdo->exec("SET client_encoding TO 'UTF8'");
        $pdo->exec("SET TIME ZONE 'Asia/Bangkok'");
    }
    return $pdo;
}

function q(string $sql, array $params = []): PDOStatement
{
    $st = db()->prepare($sql);
    foreach (array_values($params) as $i => $v) {
        $type = is_bool($v) ? PDO::PARAM_BOOL : (is_int($v) ? PDO::PARAM_INT : ($v === null ? PDO::PARAM_NULL : PDO::PARAM_STR));
        $st->bindValue($i + 1, $v, $type);
    }
    $st->execute();
    return $st;
}

function rows(string $sql, array $p = []): array { return q($sql, $p)->fetchAll(); }
function row(string $sql, array $p = []): ?array { return q($sql, $p)->fetch() ?: null; }
function val(string $sql, array $p = []): mixed { return q($sql, $p)->fetchColumn(); }

function tx(callable $fn): mixed
{
    db()->beginTransaction();
    try {
        $result = $fn();
        db()->commit();
        return $result;
    } catch (Throwable $e) {
        db()->rollBack();
        throw $e;
    }
}

function input(): array
{
    if (!empty($_POST)) return $_POST;
    $data = json_decode(file_get_contents('php://input') ?: '', true);
    return is_array($data) ? $data : [];
}

function str_in(array $in, string $key, string $label, int $max = 150, bool $required = true): string
{
    $v = $in[$key] ?? '';
    if (!is_string($v) && !is_int($v)) fail("ข้อมูล{$label}ไม่ถูกต้อง");
    $v = trim((string) $v);
    if ($required && $v === '') fail("กรุณากรอก{$label}");
    if (mb_strlen($v) > $max) fail("{$label}ยาวเกินไป");
    return $v;
}

function int_in(array $in, string $key, string $label, int $min = 1, int $max = 100000): int
{
    $v = filter_var($in[$key] ?? null, FILTER_VALIDATE_INT, ['options' => ['min_range' => $min, 'max_range' => $max]]);
    if ($v === false) fail("{$label}ต้องเป็นตัวเลขระหว่าง {$min} ถึง {$max}");
    return $v;
}

function password_in(array $in, string $key): string
{
    $v = (string) ($in[$key] ?? '');
    if (strlen($v) < 8 || strlen($v) > 72) fail('รหัสผ่านต้องยาว 8-72 ตัวอักษร');
    return $v;
}

function current_user(): array
{
    if (empty($_SESSION['uid'])) fail('กรุณาเข้าสู่ระบบ', 401);
    // ตรวจทุกคำขอ บัญชีที่ถูกระงับจะหลุดจากระบบทันที
    $u = row('SELECT id, username, full_name, department, role, is_active, password_hash FROM users WHERE id = ?', [$_SESSION['uid']]);
    if (!$u || !$u['is_active'] || $_SESSION['pw'] !== md5($u['password_hash'])) {
        $_SESSION = [];
        fail('บัญชีถูกระงับหรือเซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่', 401);
    }
    unset($u['password_hash']);
    return $u;
}

function require_admin(): array
{
    $u = current_user();
    if ($u['role'] !== 'admin') fail('เฉพาะผู้ดูแลระบบเท่านั้น', 403);
    return $u;
}

function log_action(?int $userId, string $action, string $detail = ''): void
{
    q('INSERT INTO activity_logs (user_id, action, detail) VALUES (?, ?, ?)', [$userId, $action, $detail]);
}

function new_code(string $prefix): string
{
    $chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    $s = '';
    for ($i = 0; $i < 10; $i++) $s .= $chars[random_int(0, 31)];
    return "{$prefix}-{$s}";
}

// เปลี่ยนสถานะการจองที่เกิน 24 ชั่วโมงเป็น "หมดอายุ"
function expire_reservations(): void
{
    q("UPDATE loans SET status = 'expired' WHERE status = 'reserved' AND expires_at <= now()");
}

function me_response(): array
{
    global $CONFIG;
    return ['user' => current_user(), 'max_loan_days' => $CONFIG['max_loan_days'], 'today' => date('Y-m-d')];
}
