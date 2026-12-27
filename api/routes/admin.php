<?php
return [
    'GET admin/dashboard' => function () {
        require_admin();
        $stats = row("SELECT
            (SELECT count(*) FROM loans WHERE borrowed_at IS NOT NULL) AS borrow_count,
            (SELECT count(*) FROM return_requests WHERE status = 'confirmed') AS return_count,
            (SELECT count(*) FROM loans WHERE status = 'reserved') AS reserved_count,
            (SELECT count(*) FROM loans WHERE status = 'borrowed') AS active_count,
            (SELECT COALESCE(sum(s.available_qty),0) FROM equipment_stock s JOIN equipment e ON e.id = s.equipment_id WHERE NOT e.is_deleted) AS available_qty,
            (SELECT COALESCE(sum(quantity),0) FROM repairs WHERE status <> 'done') AS repair_qty");
        $alerts = array_values(array_filter(fetch_loans("l.status = 'borrowed'"), fn($l) => $l['alert'] !== null));
        $stock = rows('SELECT e.code, e.name, e.total_qty, s.* FROM equipment e JOIN equipment_stock s ON s.equipment_id = e.id
                       WHERE NOT e.is_deleted ORDER BY e.code');
        return ['stats' => $stats, 'alerts' => $alerts, 'stock' => $stock];
    },

    'GET admin/loans' => function () {
        require_admin();
        return ['loans' => fetch_loans()];
    },

    'GET admin/logs' => function () {
        require_admin();
        return ['logs' => rows('SELECT a.*, u.full_name, u.username FROM activity_logs a LEFT JOIN users u ON u.id = a.user_id ORDER BY a.id DESC LIMIT 300')];
    },

    'GET admin/repairs' => function () {
        require_admin();
        return ['repairs' => rows('SELECT r.*, e.code, e.name, u.full_name AS reporter FROM repairs r
                                   JOIN equipment e ON e.id = r.equipment_id JOIN users u ON u.id = r.reported_by
                                   ORDER BY (r.status = \'done\'), r.id DESC')];
    },

    'POST repairs/create' => function (array $in) {
        $admin = require_admin();
        $eid = int_in($in, 'equipment_id', 'ครุภัณฑ์');
        $symptom = str_in($in, 'symptom', 'อาการชำรุด', 500);
        tx(function () use ($admin, $eid, $symptom, $in) {
            row('SELECT id FROM equipment WHERE id = ? AND NOT is_deleted FOR UPDATE', [$eid]) ?? fail('ไม่พบครุภัณฑ์', 404);
            $available = (int) val('SELECT available_qty FROM equipment_stock WHERE equipment_id = ?', [$eid]);
            if ($available < 1) fail('ไม่มีจำนวนคงเหลือให้ส่งซ่อม');
            $qty = int_in($in, 'quantity', 'จำนวน', 1, $available);
            q('INSERT INTO repairs (equipment_id, quantity, symptom, reported_by) VALUES (?,?,?,?)', [$eid, $qty, $symptom, $admin['id']]);
            log_action($admin['id'], 'บันทึกครุภัณฑ์ชำรุด', "ครุภัณฑ์ #$eid จำนวน $qty");
        });
    },

    'POST repairs/update' => function (array $in) {
        $admin = require_admin();
        $id = int_in($in, 'id', 'รหัส');
        $status = (string) ($in['status'] ?? '');
        if (!in_array($status, ['waiting', 'repairing', 'done'], true)) fail('สถานะไม่ถูกต้อง');
        $sent = (string) ($in['sent_date'] ?? '');
        if ($sent !== '' && !DateTimeImmutable::createFromFormat('!Y-m-d', $sent)) fail('วันที่ส่งซ่อมไม่ถูกต้อง');
        if ($status === 'repairing' && $sent === '') $sent = date('Y-m-d');
        $note = str_in($in, 'note', 'หมายเหตุ', 500, false);
        tx(function () use ($admin, $id, $status, $sent, $note) {
            $r = row('SELECT * FROM repairs WHERE id = ? FOR UPDATE', [$id]) ?? fail('ไม่พบรายการซ่อม', 404);
            if ($r['status'] === 'done') fail('รายการนี้ซ่อมเสร็จแล้ว');
            q("UPDATE repairs SET status = ?, sent_date = ?, note = ?, completed_at = CASE WHEN ?::text = 'done' THEN now() END WHERE id = ?",
              [$status, $sent ?: null, $note, $status, $id]);
            log_action($admin['id'], 'ปรับสถานะการซ่อม', "ซ่อม #$id เป็น $status");
        });
    },

    'GET admin/users' => function () {
        require_admin();
        return ['users' => rows('SELECT id, username, full_name, department, role, is_active FROM users ORDER BY id')];
    },

    'POST users/save' => function (array $in) {
        $admin = require_admin();
        $id = (int) ($in['id'] ?? 0);
        $username = str_in($in, 'username', 'ชื่อผู้ใช้', 50);
        $name = str_in($in, 'full_name', 'ชื่อ-สกุล');
        $dept = str_in($in, 'department', 'แผนก', 150, false);
        $role = ($in['role'] ?? '') === 'admin' ? 'admin' : 'user';
        if ($id) {
            if ($id === $admin['id'] && $role !== 'admin') fail('เปลี่ยนสิทธิ์ของตัวเองไม่ได้');
            q('UPDATE users SET username=?, full_name=?, department=?, role=? WHERE id=?', [$username, $name, $dept, $role, $id]);
        } else {
            $hash = password_hash(password_in($in, 'password'), PASSWORD_DEFAULT);
            q('INSERT INTO users (username, password_hash, full_name, department, role) VALUES (?,?,?,?,?)', [$username, $hash, $name, $dept, $role]);
        }
        log_action($admin['id'], $id ? 'แก้ไขบัญชีผู้ใช้' : 'เพิ่มบัญชีผู้ใช้', $username);
    },

    'POST users/toggle' => function (array $in) {
        $admin = require_admin();
        $id = int_in($in, 'id', 'รหัส');
        if ($id === $admin['id']) fail('ระงับบัญชีตัวเองไม่ได้');
        q('UPDATE users SET is_active = NOT is_active WHERE id = ?', [$id]);
        log_action($admin['id'], 'ระงับ/เปิดใช้บัญชี', "ผู้ใช้ #$id");
    },

    'POST users/reset' => function (array $in) {
        $admin = require_admin();
        $id = int_in($in, 'id', 'รหัส');
        q('UPDATE users SET password_hash = ? WHERE id = ?', [password_hash(password_in($in, 'password'), PASSWORD_DEFAULT), $id]);
        if ($id === $admin['id']) $_SESSION['pw'] = md5((string) val('SELECT password_hash FROM users WHERE id = ?', [$id]));
        log_action($admin['id'], 'รีเซ็ตรหัสผ่าน', "ผู้ใช้ #$id");
    },
];
