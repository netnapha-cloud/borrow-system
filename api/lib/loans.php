<?php
// ดึงรายการยืมพร้อมรายการครุภัณฑ์และคำขอคืนที่รอยืนยัน
function fetch_loans(string $where = 'TRUE', array $params = []): array
{
    global $CONFIG;
    $loans = rows("SELECT l.*, u.full_name, u.username, u.department, a.full_name AS approver
                   FROM loans l JOIN users u ON u.id = l.user_id LEFT JOIN users a ON a.id = l.approved_by
                   WHERE $where ORDER BY l.id DESC LIMIT 500", $params);
    if (!$loans) return [];
    $ids = implode(',', array_map(fn($l) => (int) $l['id'], $loans));
    $items = $pending = [];
    foreach (rows("SELECT i.*, e.name, e.code FROM loan_items i JOIN equipment e ON e.id = i.equipment_id
                   WHERE i.loan_id IN ($ids) ORDER BY i.id") as $i) {
        $items[$i['loan_id']][] = $i;
    }
    foreach (rows("SELECT * FROM return_requests WHERE status = 'pending' AND loan_id IN ($ids)") as $r) {
        $r['items'] = rows('SELECT ri.*, e.name, e.code FROM return_request_items ri
                            JOIN loan_items i ON i.id = ri.loan_item_id JOIN equipment e ON e.id = i.equipment_id
                            WHERE ri.request_id = ? ORDER BY ri.id', [$r['id']]);
        $pending[$r['loan_id']] = $r;
    }
    $today = new DateTimeImmutable('today');
    foreach ($loans as &$l) {
        $l['items'] = $items[$l['id']] ?? [];
        $l['pending_return'] = $pending[$l['id']] ?? null;
        $l['alert'] = null;
        if ($l['status'] === 'borrowed') {
            $days = (int) $today->diff(new DateTimeImmutable($l['due_date']))->format('%r%a');
            $l['days_left'] = $days;
            if ($days < 0) $l['alert'] = 'overdue';
            elseif ($days === 0) $l['alert'] = 'due_today';
            elseif ($days <= $CONFIG['due_soon_days']) $l['alert'] = 'due_soon';
        }
    }
    return $loans;
}
