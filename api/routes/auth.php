<?php
return [
    'POST login' => function (array $in) {
        $u = row('SELECT * FROM users WHERE username = ?', [str_in($in, 'username', 'ชื่อผู้ใช้', 50)]);
        if (!$u || !password_verify((string) ($in['password'] ?? ''), $u['password_hash'])) {
            usleep(500000);
            fail('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
        }
        if (!$u['is_active']) fail('บัญชีนี้ถูกระงับการใช้งาน', 403);
        session_regenerate_id(true);
        $_SESSION['uid'] = $u['id'];
        $_SESSION['pw'] = md5($u['password_hash']); // รีเซ็ตรหัสผ่านแล้วเซสชันเดิมใช้ไม่ได้
        log_action($u['id'], 'เข้าสู่ระบบ');
        return me_response();
    },
    'GET me' => fn() => me_response(),
    'POST logout' => function () {
        $_SESSION = [];
        session_destroy();
    },
    'POST password' => function (array $in) {
        $u = current_user();
        $hash = val('SELECT password_hash FROM users WHERE id = ?', [$u['id']]);
        if (!password_verify((string) ($in['old_password'] ?? ''), $hash)) fail('รหัสผ่านเดิมไม่ถูกต้อง');
        $new = password_hash(password_in($in, 'new_password'), PASSWORD_DEFAULT);
        q('UPDATE users SET password_hash = ? WHERE id = ?', [$new, $u['id']]);
        $_SESSION['pw'] = md5($new);
        log_action($u['id'], 'เปลี่ยนรหัสผ่าน');
    },
];
