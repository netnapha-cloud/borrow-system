-- ข้อมูลตัวอย่าง: ควรเปลี่ยนรหัสผ่านก่อนใช้งานจริง
SET client_encoding = 'UTF8';
INSERT INTO users (username, password_hash, full_name, department, role) VALUES
 ('admin',  '$2y$10$A55UfKG0UU/CTLpXg.XidOQybsLV3TfZHO.b0WZzajQU.NsgPpRWW', 'ผู้ดูแลระบบ', 'งานพัสดุ', 'admin'),
 ('user01', '$2y$10$GGffQzYC/Lv.YJB1U1A4tOf0iZ13PWbKCNMrKcJ6NEAGB759IA8sq', 'ผู้ใช้ทดสอบ หนึ่ง', 'เทคโนโลยีคอมพิวเตอร์', 'user'),
 ('user02', '$2y$10$GGffQzYC/Lv.YJB1U1A4tOf0iZ13PWbKCNMrKcJ6NEAGB759IA8sq', 'ผู้ใช้ทดสอบ สอง', 'เทคโนโลยีคอมพิวเตอร์', 'user');
INSERT INTO categories (name) VALUES ('คอมพิวเตอร์'), ('อุปกรณ์ต่อพ่วง'), ('โสตทัศนูปกรณ์');
INSERT INTO equipment (category_id, code, name, description, total_qty) VALUES
 (1, 'COM-001', 'โน้ตบุ๊ก', 'โน้ตบุ๊กสำหรับการเรียนการสอน', 5),
 (2, 'MOU-001', 'เมาส์ USB', 'เมาส์แบบมีสาย', 20),
 (2, 'KEY-001', 'คีย์บอร์ด USB', 'คีย์บอร์ดภาษาไทย-อังกฤษ', 15),
 (2, 'CAM-001', 'กล้องเว็บแคม', 'ความละเอียด HD', 4),
 (3, 'PRJ-001', 'โปรเจกเตอร์', 'พร้อมสาย HDMI', 3),
 (3, 'SPK-001', 'ลำโพงพกพา', 'ลำโพงบลูทูท', 2);
