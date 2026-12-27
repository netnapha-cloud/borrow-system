<?php
function lock_loan(int $id): array
{
    return row('SELECT * FROM loans WHERE id = ? FOR UPDATE', [$id]) ?? fail('ไม่พบรายการ', 404);
}

return [
    'POST loans/reserve' => function (array $in) {
        global $CONFIG;
        $u = current_user();
        if ($u['role'] !== 'user') fail('การจองใช้สำหรับบัญชีผู้ใช้งาน', 403);

        $due = DateTimeImmutable::createFromFormat('!Y-m-d', (string) ($in['due_date'] ?? ''));
        $today = new DateTimeImmutable('today');
        // ต้องคืนอย่างน้อยพรุ่งนี้ เพราะมีเวลามารับภายใน 24 ชั่วโมง
        if (!$due || $due < $today->modify('+1 day') || $due > $today->modify("+{$CONFIG['max_loan_days']} days")) {
            fail("วันกำหนดคืนต้องอยู่ระหว่างพรุ่งนี้ถึง {$CONFIG['max_loan_days']} วันข้างหน้า");
        }
        $cart = [];
        foreach ((array) ($in['items'] ?? []) as $item) {
            $eid = int_in((array) $item, 'equipment_id', 'ครุภัณฑ์');
            $cart[$eid] = ($cart[$eid] ?? 0) + int_in((array) $item, 'quantity', 'จำนวน');
        }
        if (!$cart) fail('กรุณาเลือกครุภัณฑ์');
        ksort($cart); // ล็อกตามลำดับเดียวกันเสมอ กัน deadlock

        return tx(function () use ($u, $cart, $due) {
            global $CONFIG;
            foreach ($cart as $eid => $qty) {
                $e = row('SELECT name FROM equipment WHERE id = ? AND NOT is_deleted FOR UPDATE', [$eid]) ?? fail('ไม่พบครุภัณฑ์', 404);
                $available = (int) val('SELECT available_qty FROM equipment_stock WHERE equipment_id = ?', [$eid]);
                if ($qty > $available) fail("{$e['name']} คงเหลือไม่พอ (เหลือ $available)");
            }
            $id = (int) val("INSERT INTO loans (user_id, qr_code, expires_at, due_date)
                             VALUES (?, ?, now() + make_interval(hours => ?), ?) RETURNING id",
                             [$u['id'], new_code('B'), (int) $CONFIG['reserve_hours'], $due->format('Y-m-d')]);
            foreach ($cart as $eid => $qty) {
                q('INSERT INTO loan_items (loan_id, equipment_id, quantity) VALUES (?,?,?)', [$id, $eid, $qty]);
            }
            log_action($u['id'], 'จองครุภัณฑ์', "รายการ #$id");
            return ['id' => $id];
        });
    },

    'GET loans/mine' => function () {
        $u = current_user();
        return ['loans' => fetch_loans('l.user_id = ?', [$u['id']])];
    },

    'POST loans/cancel' => function (array $in) {
        $u = current_user();
        $id = int_in($in, 'id', 'รหัส');
        tx(function () use ($u, $id) {
            $l = lock_loan($id);
            if ($u['role'] !== 'admin' && $l['user_id'] !== $u['id']) fail('ไม่มีสิทธิ์', 403);
            if ($l['status'] !== 'reserved') fail('ยกเลิกได้เฉพาะรายการที่ยังจองอยู่');
            q("UPDATE loans SET status = 'cancelled' WHERE id = ?", [$id]);
            log_action($u['id'], 'ยกเลิกการจอง', "รายการ #$id");
        });
    },

    // ผู้ใช้แจ้งคืน (เลือกรายการและจำนวน) แล้วได้ QR สำหรับให้ผู้ดูแลสแกน
    'POST returns/create' => function (array $in) {
        $u = current_user();
        $loanId = int_in($in, 'loan_id', 'รหัส');
        tx(function () use ($u, $loanId, $in) {
            $l = lock_loan($loanId);
            if ($l['user_id'] !== $u['id']) fail('ไม่มีสิทธิ์', 403);
            if ($l['status'] !== 'borrowed') fail('รายการนี้ไม่ได้อยู่ระหว่างการยืม');
            q("UPDATE return_requests SET status = 'cancelled' WHERE loan_id = ? AND status = 'pending'", [$loanId]);
            $requestId = (int) val('INSERT INTO return_requests (loan_id, qr_code) VALUES (?,?) RETURNING id', [$loanId, new_code('R')]);
            $seen = [];
            foreach ((array) ($in['items'] ?? []) as $item) {
                $itemId = int_in((array) $item, 'loan_item_id', 'รายการ');
                $li = row('SELECT * FROM loan_items WHERE id = ? AND loan_id = ?', [$itemId, $loanId]) ?? fail('ไม่พบรายการ');
                $qty = int_in((array) $item, 'quantity', 'จำนวน', 1, $li['quantity'] - $li['returned_qty']);
                if (isset($seen[$itemId])) fail('รายการซ้ำ');
                $seen[$itemId] = true;
                q('INSERT INTO return_request_items (request_id, loan_item_id, quantity) VALUES (?,?,?)', [$requestId, $itemId, $qty]);
            }
            if (!$seen) fail('กรุณาเลือกรายการที่จะคืน');
            log_action($u['id'], 'แจ้งคืนครุภัณฑ์', "รายการ #$loanId");
        });
    },

    // สร้าง QR Code ด้วยไลบรารี phpqrcode แล้วส่งเป็น SVG
    'GET qr' => function () {
        $u = current_user();
        $code = str_in($_GET, 'code', 'รหัส', 20);
        $owner = val('SELECT user_id FROM loans WHERE qr_code = ?
                      UNION ALL SELECT l.user_id FROM return_requests r JOIN loans l ON l.id = r.loan_id WHERE r.qr_code = ?', [$code, $code]);
        if ($owner === false || ($u['role'] !== 'admin' && $owner !== $u['id'])) fail('ไม่พบ QR Code', 404);

        require_once __DIR__ . '/../lib/phpqrcode/qrlib.php';
        $matrix = @QRcode::text($code, false, QR_ECLEVEL_M, 1, 0);
        $size = count($matrix) + 8;
        $path = '';
        foreach ($matrix as $y => $line) {
            foreach (str_split($line) as $x => $bit) {
                if ($bit === '1') $path .= 'M' . ($x + 4) . ' ' . ($y + 4) . 'h1v1h-1z';
            }
        }
        header('Content-Type: image/svg+xml');
        echo "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 $size $size\" shape-rendering=\"crispEdges\">"
           . "<rect width=\"$size\" height=\"$size\" fill=\"#fff\"/><path d=\"$path\" fill=\"#000\"/></svg>";
        exit;
    },

    // ผู้ดูแลสแกน QR: แสดงข้อมูลให้ตรวจสอบก่อนยืนยัน
    'GET scan' => function () {
        require_admin();
        $code = strtoupper(str_in($_GET, 'code', 'รหัส', 20));
        if (str_starts_with($code, 'B-')) {
            $loan = fetch_loans('l.qr_code = ?', [$code])[0] ?? fail('ไม่พบรายการจองนี้', 404);
            $why = ['borrowed' => 'ยืนยันการยืมไปแล้ว', 'returned' => 'คืนครบแล้ว', 'cancelled' => 'ถูกยกเลิก', 'expired' => 'หมดอายุแล้ว (เกิน 24 ชั่วโมง)'];
            if ($loan['status'] !== 'reserved') fail('QR นี้ใช้ไม่ได้: รายการ' . $why[$loan['status']]);
            return ['type' => 'borrow', 'loan' => $loan];
        }
        $loanId = val("SELECT loan_id FROM return_requests WHERE qr_code = ? AND status = 'pending'", [$code]);
        if ($loanId === false) fail('ไม่พบ QR นี้ หรือถูกใช้/ยกเลิกไปแล้ว', 404);
        return ['type' => 'return', 'loan' => fetch_loans('l.id = ?', [$loanId])[0]];
    },

    'POST scan/borrow' => function (array $in) {
        $admin = require_admin();
        $id = int_in($in, 'loan_id', 'รหัส');
        tx(function () use ($admin, $id) {
            $l = lock_loan($id);
            if ($l['status'] !== 'reserved' || strtotime($l['expires_at']) <= time()) fail('รายการนี้ยืนยันไม่ได้ (อาจหมดอายุหรือยืนยันไปแล้ว)');
            q("UPDATE loans SET status = 'borrowed', borrowed_at = now(), approved_by = ? WHERE id = ?", [$admin['id'], $id]);
            log_action($admin['id'], 'ยืนยันการยืม', "รายการ #$id");
        });
    },

    'POST scan/return' => function (array $in) {
        $admin = require_admin();
        $requestId = int_in($in, 'request_id', 'รหัส');
        tx(function () use ($admin, $requestId, $in) {
            $loanId = val('SELECT loan_id FROM return_requests WHERE id = ?', [$requestId]);
            if ($loanId === false) fail('ไม่พบคำขอคืน', 404);
            lock_loan($loanId);
            if (val('SELECT status FROM return_requests WHERE id = ?', [$requestId]) !== 'pending') fail('คำขอคืนนี้ถูกดำเนินการไปแล้ว');

            $given = array_column((array) ($in['items'] ?? []), null, 'id');
            $received = 0;
            foreach (rows('SELECT ri.*, i.equipment_id FROM return_request_items ri JOIN loan_items i ON i.id = ri.loan_item_id WHERE ri.request_id = ?', [$requestId]) as $ri) {
                $g = (array) ($given[$ri['id']] ?? fail('ข้อมูลการตรวจสอบไม่ครบ'));
                $good = int_in($g, 'good_qty', 'จำนวนสภาพดี', 0, $ri['quantity']);
                $bad = int_in($g, 'damaged_qty', 'จำนวนชำรุด', 0, $ri['quantity'] - $good);
                $note = str_in($g, 'note', 'อาการชำรุด', 500, $bad > 0);
                q('UPDATE return_request_items SET good_qty=?, damaged_qty=?, note=? WHERE id=?', [$good, $bad, $note, $ri['id']]);
                q('UPDATE loan_items SET returned_qty = returned_qty + ? WHERE id = ?', [$good + $bad, $ri['loan_item_id']]);
                if ($bad > 0) {
                    q('INSERT INTO repairs (equipment_id, loan_id, quantity, symptom, reported_by) VALUES (?,?,?,?,?)',
                      [$ri['equipment_id'], $loanId, $bad, $note, $admin['id']]);
                }
                $received += $good + $bad;
            }
            if ($received === 0) fail('ยังไม่ได้ระบุจำนวนที่ได้รับคืน');
            q("UPDATE return_requests SET status = 'confirmed', confirmed_at = now(), confirmed_by = ? WHERE id = ?", [$admin['id'], $requestId]);
            q("UPDATE loans SET status = 'returned', returned_at = now() WHERE id = ?
               AND NOT EXISTS (SELECT 1 FROM loan_items WHERE loan_id = loans.id AND returned_qty < quantity)", [$loanId]);
            log_action($admin['id'], 'ยืนยันการคืน', "รายการ #$loanId รับคืน $received ชิ้น");
        });
    },
];
