<?php
function equipment_input(array $in): array
{
    $categoryId = int_in($in, 'category_id', 'หมวดหมู่');
    if (!val('SELECT 1 FROM categories WHERE id = ?', [$categoryId])) fail('ไม่พบหมวดหมู่');
    return [
        $categoryId,
        str_in($in, 'code', 'เลขครุภัณฑ์', 50),
        str_in($in, 'name', 'ชื่อครุภัณฑ์'),
        str_in($in, 'description', 'รายละเอียด', 1000, false),
        int_in($in, 'total_qty', 'จำนวน', 0),
    ];
}

function save_image(): ?string
{
    $f = $_FILES['image'] ?? null;
    if (!$f || $f['error'] === UPLOAD_ERR_NO_FILE) return null;
    if ($f['error'] !== UPLOAD_ERR_OK || $f['size'] > 2 * 1024 * 1024) fail('รูปภาพต้องมีขนาดไม่เกิน 2 MB');
    $types = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp'];
    $mime = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']);
    if (!isset($types[$mime])) fail('รองรับเฉพาะรูป JPG, PNG หรือ WEBP');
    $name = bin2hex(random_bytes(12)) . '.' . $types[$mime];
    if (!move_uploaded_file($f['tmp_name'], __DIR__ . '/../../uploads/' . $name)) fail('บันทึกรูปไม่สำเร็จ ตรวจสอบโฟลเดอร์ uploads', 500);
    return 'uploads/' . $name;
}

return [
    'GET equipment' => function () {
        current_user();
        return [
            'categories' => rows('SELECT * FROM categories ORDER BY name'),
            'items' => rows('SELECT e.*, c.name AS category, s.reserved_qty, s.borrowed_qty, s.repair_qty, s.available_qty
                             FROM equipment e JOIN categories c ON c.id = e.category_id
                             JOIN equipment_stock s ON s.equipment_id = e.id
                             WHERE NOT e.is_deleted ORDER BY e.code'),
        ];
    },
    // ใช้ POST ทั้งเพิ่มและแก้ไข เพราะต้องรองรับการอัปโหลดไฟล์
    'POST equipment/save' => function (array $in) {
        $admin = require_admin();
        $data = equipment_input($in);
        $id = (int) ($in['id'] ?? 0);
        $image = save_image();
        tx(function () use ($admin, $data, $id, $image) {
            if ($id) {
                if (!row('SELECT id FROM equipment WHERE id = ? AND NOT is_deleted FOR UPDATE', [$id])) fail('ไม่พบครุภัณฑ์', 404);
                $s = row('SELECT * FROM equipment_stock WHERE equipment_id = ?', [$id]);
                $inUse = $s['reserved_qty'] + $s['borrowed_qty'] + $s['repair_qty'];
                if ($data[4] < $inUse) fail("จำนวนรวมต้องไม่น้อยกว่าที่จอง/ยืม/ซ่อมอยู่ ($inUse)");
                q('UPDATE equipment SET category_id=?, code=?, name=?, description=?, total_qty=?, image_path=COALESCE(?, image_path) WHERE id=?',
                  [...$data, $image, $id]);
            } else {
                q('INSERT INTO equipment (category_id, code, name, description, total_qty, image_path) VALUES (?,?,?,?,?,?)', [...$data, $image]);
            }
            log_action($admin['id'], $id ? 'แก้ไขครุภัณฑ์' : 'เพิ่มครุภัณฑ์', "{$data[1]} {$data[2]}");
        });
    },
    'POST equipment/delete' => function (array $in) {
        $admin = require_admin();
        $id = int_in($in, 'id', 'รหัส');
        tx(function () use ($admin, $id) {
            $e = row('SELECT * FROM equipment WHERE id = ? AND NOT is_deleted FOR UPDATE', [$id]) ?? fail('ไม่พบครุภัณฑ์', 404);
            $s = row('SELECT * FROM equipment_stock WHERE equipment_id = ?', [$id]);
            if ($s['reserved_qty'] + $s['borrowed_qty'] + $s['repair_qty'] > 0) fail('ลบไม่ได้ ยังมีรายการจอง ยืม หรือซ่อมค้างอยู่');
            // ลบแบบซ่อน เพื่อให้ประวัติเดิมยังอยู่ และปล่อยเลขครุภัณฑ์ให้ใช้ใหม่ได้
            q("UPDATE equipment SET is_deleted = TRUE, code = left(code, 35) || '#del' || id WHERE id = ?", [$id]);
            log_action($admin['id'], 'ลบครุภัณฑ์', "{$e['code']} {$e['name']}");
        });
    },
    'POST categories/save' => function (array $in) {
        require_admin();
        $name = str_in($in, 'name', 'ชื่อหมวดหมู่', 100);
        $id = (int) ($in['id'] ?? 0);
        $id ? q('UPDATE categories SET name = ? WHERE id = ?', [$name, $id]) : q('INSERT INTO categories (name) VALUES (?)', [$name]);
    },
    'POST categories/delete' => function (array $in) {
        require_admin();
        $id = int_in($in, 'id', 'รหัส');
        if (val('SELECT 1 FROM equipment WHERE category_id = ? LIMIT 1', [$id])) fail('ลบไม่ได้ มีครุภัณฑ์ (รวมที่ลบแล้ว) อยู่ในหมวดนี้');
        q('DELETE FROM categories WHERE id = ?', [$id]);
    },
];
