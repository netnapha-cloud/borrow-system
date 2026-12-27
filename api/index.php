<?php
declare(strict_types=1);

require __DIR__ . '/lib/core.php';
require __DIR__ . '/lib/loans.php';

ini_set('display_errors', '0');
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

session_name('EQBSESSID');
session_set_cookie_params(['httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']), 'path' => '/']);
ini_set('session.use_strict_mode', '1');
session_start();

try {
    $method = $_SERVER['REQUEST_METHOD'];
    // ป้องกัน CSRF: คำขอที่แก้ไขข้อมูลต้องมาจากหน้าเว็บของระบบ
    if ($method !== 'GET' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') !== 'fetch') fail('คำขอไม่ถูกต้อง', 403);

    $routes = require __DIR__ . '/routes/auth.php';
    $routes += require __DIR__ . '/routes/equipment.php';
    $routes += require __DIR__ . '/routes/loans.php';
    $routes += require __DIR__ . '/routes/admin.php';

    $key = $method . ' ' . ($_GET['r'] ?? '');
    if (!isset($routes[$key])) fail('ไม่พบบริการที่ร้องขอ', 404);

    expire_reservations();
    echo json_encode($routes[$key](input()) ?? ['ok' => true], JSON_UNESCAPED_UNICODE);
} catch (ApiError $e) {
    http_response_code($e->status);
    echo json_encode(['error' => $e->getMessage()], JSON_UNESCAPED_UNICODE);
} catch (PDOException $e) {
    error_log($e->getMessage());
    $dup = $e->getCode() === '23505';
    http_response_code($dup ? 400 : 500);
    echo json_encode(['error' => $dup ? 'ข้อมูลนี้มีอยู่แล้ว (ชื่อหรือรหัสซ้ำ)' : 'เชื่อมต่อหรือประมวลผลฐานข้อมูลไม่สำเร็จ ตรวจสอบ api/config.php และ PostgreSQL'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log((string) $e);
    http_response_code(500);
    echo json_encode(['error' => 'เกิดข้อผิดพลาดในระบบ'], JSON_UNESCAPED_UNICODE);
}
