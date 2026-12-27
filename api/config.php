<?php
// ตั้งค่าการเชื่อมต่อฐานข้อมูล: แก้ password ให้ตรงกับตอนติดตั้ง PostgreSQL
return [
    'db_host' => getenv('DB_HOST') ?: 'localhost',
    'db_port' => getenv('DB_PORT') ?: '5432',
    'db_name' => getenv('DB_NAME') ?: 'borrow_db',
    'db_user' => getenv('DB_USER') ?: 'postgres',
    'db_pass' => getenv('DB_PASS') ?: 'postgres',

    'reserve_hours' => 24,   // อายุการจอง (ชั่วโมง)
    'max_loan_days' => 7,    // กำหนดวันคืนได้ไกลสุด (วัน)
    'due_soon_days' => 1,    // แจ้งเตือน "ใกล้ถึงกำหนด" ล่วงหน้า (วัน)
];
