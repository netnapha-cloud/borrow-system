-- ฐานข้อมูลระบบยืม-คืนครุภัณฑ์ (PostgreSQL 13 ขึ้นไป)
-- คำเตือน: ไฟล์นี้จะลบตารางเดิมแล้วสร้างใหม่
SET client_encoding = 'UTF8';
DROP VIEW IF EXISTS equipment_stock;
DROP TABLE IF EXISTS activity_logs, repairs, return_request_items, return_requests,
                     loan_items, loans, equipment, categories, users CASCADE;

CREATE TABLE users (
    id             SERIAL PRIMARY KEY,
    username       VARCHAR(50)  NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,
    full_name      VARCHAR(150) NOT NULL,
    department     VARCHAR(150) NOT NULL DEFAULT '',
    role           VARCHAR(10)  NOT NULL DEFAULT 'user' CHECK (role IN ('admin','user')),
    is_active      BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT now()
);

CREATE TABLE categories (
    id    SERIAL PRIMARY KEY,
    name  VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE equipment (
    id           SERIAL PRIMARY KEY,
    category_id  INT NOT NULL REFERENCES categories(id),
    code         VARCHAR(50)  NOT NULL UNIQUE,          -- เลขครุภัณฑ์
    name         VARCHAR(150) NOT NULL,
    description  TEXT NOT NULL DEFAULT '',
    image_path   VARCHAR(255),
    total_qty    INT NOT NULL CHECK (total_qty >= 0),
    is_deleted   BOOLEAN NOT NULL DEFAULT FALSE,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE loans (
    id           SERIAL PRIMARY KEY,
    user_id      INT NOT NULL REFERENCES users(id),
    status       VARCHAR(10) NOT NULL DEFAULT 'reserved'
                 CHECK (status IN ('reserved','borrowed','returned','cancelled','expired')),
    qr_code      VARCHAR(20) NOT NULL UNIQUE,           -- ข้อมูลใน QR สำหรับยืนยันการยืม
    reserved_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    expires_at   TIMESTAMPTZ NOT NULL,                  -- จอง + 24 ชั่วโมง
    due_date     DATE NOT NULL,
    borrowed_at  TIMESTAMPTZ,
    returned_at  TIMESTAMPTZ,
    approved_by  INT REFERENCES users(id)
);

CREATE TABLE loan_items (
    id            SERIAL PRIMARY KEY,
    loan_id       INT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    equipment_id  INT NOT NULL REFERENCES equipment(id),
    quantity      INT NOT NULL CHECK (quantity > 0),
    returned_qty  INT NOT NULL DEFAULT 0 CHECK (returned_qty >= 0 AND returned_qty <= quantity),
    UNIQUE (loan_id, equipment_id)
);

CREATE TABLE return_requests (
    id            SERIAL PRIMARY KEY,
    loan_id       INT NOT NULL REFERENCES loans(id) ON DELETE CASCADE,
    status        VARCHAR(10) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
    qr_code       VARCHAR(20) NOT NULL UNIQUE,
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    confirmed_at  TIMESTAMPTZ,
    confirmed_by  INT REFERENCES users(id)
);

CREATE TABLE return_request_items (
    id            SERIAL PRIMARY KEY,
    request_id    INT NOT NULL REFERENCES return_requests(id) ON DELETE CASCADE,
    loan_item_id  INT NOT NULL REFERENCES loan_items(id),
    quantity      INT NOT NULL CHECK (quantity > 0),    -- จำนวนที่แจ้งคืน
    good_qty      INT NOT NULL DEFAULT 0,               -- ได้รับคืนสภาพดี
    damaged_qty   INT NOT NULL DEFAULT 0,               -- ได้รับคืนแต่ชำรุด
    note          TEXT NOT NULL DEFAULT ''
);

CREATE TABLE repairs (
    id            SERIAL PRIMARY KEY,
    equipment_id  INT NOT NULL REFERENCES equipment(id),
    loan_id       INT REFERENCES loans(id),
    quantity      INT NOT NULL CHECK (quantity > 0),
    symptom       TEXT NOT NULL,
    status        VARCHAR(10) NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','repairing','done')),
    reported_by   INT NOT NULL REFERENCES users(id),
    reported_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    sent_date     DATE,
    completed_at  TIMESTAMPTZ,
    note          TEXT NOT NULL DEFAULT ''
);

CREATE TABLE activity_logs (
    id          SERIAL PRIMARY KEY,
    user_id     INT REFERENCES users(id),
    action      VARCHAR(100) NOT NULL,
    detail      TEXT NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX idx_loans_user ON loans(user_id);
CREATE INDEX idx_loans_status ON loans(status);
CREATE INDEX idx_items_equipment ON loan_items(equipment_id);

-- จำนวนคงเหลือคำนวณจากรายการจริงเสมอ การจองที่หมดอายุจึงคืนยอดให้ทันที
CREATE VIEW equipment_stock AS
SELECT e.id AS equipment_id,
       COALESCE(l.reserved, 0)::int AS reserved_qty,
       COALESCE(l.borrowed, 0)::int AS borrowed_qty,
       COALESCE(r.repair, 0)::int   AS repair_qty,
       (e.total_qty - COALESCE(l.reserved,0) - COALESCE(l.borrowed,0) - COALESCE(r.repair,0))::int AS available_qty
FROM equipment e
LEFT JOIN (
    SELECT i.equipment_id,
           SUM(i.quantity) FILTER (WHERE n.status = 'reserved' AND n.expires_at > now()) AS reserved,
           SUM(i.quantity - i.returned_qty) FILTER (WHERE n.status = 'borrowed') AS borrowed
    FROM loan_items i JOIN loans n ON n.id = i.loan_id
    GROUP BY i.equipment_id
) l ON l.equipment_id = e.id
LEFT JOIN (
    SELECT equipment_id, SUM(quantity) AS repair FROM repairs WHERE status <> 'done' GROUP BY equipment_id
) r ON r.equipment_id = e.id;
