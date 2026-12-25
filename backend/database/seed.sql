
USE bluemoon;
SET NAMES utf8mb4;
-- Du lieu mau BlueMoon
-- Ten va ma dinh danh chi dung cho muc dich mo phong.
-- Khong su dung CCCD that.
-- INSERT IGNORE de co the chay lai ma khong tao ban ghi trung.
-- Chỉ chạy trên database đã tạo schema và chưa có dữ liệu nghiệp vụ.
-- Không sử dụng trên database đang vận hành hoặc chứa dữ liệu thật.
START TRANSACTION;

-- 1. Tai khoan demo
-- Mat khau duoc ma hoa bang BCrypt cost 10.

INSERT IGNORE INTO accounts
    (id, username, password_hash, name, role, is_active)
VALUES
('10000000-0000-4000-8000-000000000001', 'admin',
 '$2b$10$JTcxNT1A0iMHrXJVpZAhaOhrYhUuSCUZucdX.Guzi5tZZ6Q3WLjQC',
 'Quản trị viên', 'admin', 1),

('10000000-0000-4000-8000-000000000002', 'manager',
 '$2b$10$lgjsFmOkv4KDAdAPxXgrPuY4QiTSmWp5RkhX0WLfHbM9Il6OopZ16',
 'Ban quản trị', 'manager', 1),

('10000000-0000-4000-8000-000000000003', 'treasurer',
 '$2b$10$49AMnpfxt8WdFHaYK7Sun.WGzc/wMimgkKMeuxrkBLZzxZd2KA5ye',
 'Thủ quỹ', 'treasurer', 1);

-- 2. Ho gia dinh
INSERT IGNORE INTO households
    (id, apartment_number, area, head_name)
VALUES
('20000000-0000-4000-8000-000000000001', 'A-101', 72.50, 'Nguyễn Văn Hùng'),
('20000000-0000-4000-8000-000000000002', 'A-102', 68.00, 'Trần Quốc Bảo'),
('20000000-0000-4000-8000-000000000003', 'A-201', 85.25, 'Lê Thanh Sơn'),
('20000000-0000-4000-8000-000000000004', 'A-202', 64.50, 'Phạm Thị Hương'),
('20000000-0000-4000-8000-000000000005', 'B-101', 91.00, 'Hoàng Đức Thắng'),
('20000000-0000-4000-8000-000000000006', 'B-102', 76.80, 'Vũ Thị Mai'),
('20000000-0000-4000-8000-000000000007', 'B-201', 58.40, 'Đỗ Anh Tuấn'),
('20000000-0000-4000-8000-000000000008', 'B-202', 82.75, 'Bùi Văn Long'),
('20000000-0000-4000-8000-000000000009', 'C-101', 69.30, 'Đinh Công Thành'),
('20000000-0000-4000-8000-000000000010', 'C-102', 96.20, 'Tô Minh Đức'),
('20000000-0000-4000-8000-000000000011', 'C-201', 61.10, 'Hà Trọng Nghĩa'),
('20000000-0000-4000-8000-000000000012', 'C-202', 88.60, 'Mai Xuân Trường');

-- 3. Nhan khau (27 nguoi)
INSERT IGNORE INTO residents
    (id, household_id, full_name, birth_date, national_id, relationship)
VALUES
('30000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'Nguyễn Văn Hùng', '1982-01-11', '900000000001', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 'Phan Thị Thảo', '1985-03-12', '900000000002', 'Vợ/chồng'),
('30000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000001', 'Nguyễn Gia Huy', '2012-06-20', NULL, 'Con'),

('30000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000002', 'Trần Quốc Bảo', '1978-08-04', '900000000004', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000005', '20000000-0000-4000-8000-000000000002', 'Đặng Thu Trang', '1981-09-15', '900000000005', 'Vợ/chồng'),

('30000000-0000-4000-8000-000000000006', '20000000-0000-4000-8000-000000000003', 'Lê Thanh Sơn', '1975-02-18', '900000000006', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000007', '20000000-0000-4000-8000-000000000003', 'Lê Khánh Linh', '2005-04-22', '900000000007', 'Con'),

('30000000-0000-4000-8000-000000000008', '20000000-0000-4000-8000-000000000004', 'Phạm Thị Hương', '1988-11-03', '900000000008', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000009', '20000000-0000-4000-8000-000000000004', 'Phạm Bảo Ngọc', '2018-07-09', NULL, 'Con'),

('30000000-0000-4000-8000-000000000010', '20000000-0000-4000-8000-000000000005', 'Hoàng Đức Thắng', '1969-05-27', '900000000010', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000011', '20000000-0000-4000-8000-000000000005', 'Ngô Thị Hạnh', '1972-10-13', '900000000011', 'Vợ/chồng'),

('30000000-0000-4000-8000-000000000012', '20000000-0000-4000-8000-000000000006', 'Vũ Thị Mai', '1990-12-01', '900000000012', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000013', '20000000-0000-4000-8000-000000000006', 'Trịnh Minh Khang', '2010-01-17', NULL, 'Con'),

('30000000-0000-4000-8000-000000000014', '20000000-0000-4000-8000-000000000007', 'Đỗ Anh Tuấn', '1986-06-25', '900000000014', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000015', '20000000-0000-4000-8000-000000000007', 'Lương Phương Anh', '1991-08-28', '900000000015', 'Vợ/chồng'),

('30000000-0000-4000-8000-000000000016', '20000000-0000-4000-8000-000000000008', 'Bùi Văn Long', '1983-03-30', '900000000016', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000017', '20000000-0000-4000-8000-000000000008', 'Bùi Hà My', '2008-09-05', NULL, 'Con'),

('30000000-0000-4000-8000-000000000018', '20000000-0000-4000-8000-000000000009', 'Đinh Công Thành', '1979-04-14', '900000000018', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000019', '20000000-0000-4000-8000-000000000009', 'Cao Thị Yến', '1982-05-16', '900000000019', 'Vợ/chồng'),

('30000000-0000-4000-8000-000000000020', '20000000-0000-4000-8000-000000000010', 'Tô Minh Đức', '1992-07-19', '900000000020', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000021', '20000000-0000-4000-8000-000000000010', 'Tô Nhật Minh', '2016-02-21', NULL, 'Con'),

('30000000-0000-4000-8000-000000000022', '20000000-0000-4000-8000-000000000011', 'Hà Trọng Nghĩa', '1987-10-23', '900000000022', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000023', '20000000-0000-4000-8000-000000000011', 'Dương Thị Nhung', '1989-11-24', '900000000023', 'Vợ/chồng'),
('30000000-0000-4000-8000-000000000024', '20000000-0000-4000-8000-000000000011', 'Hà Tuấn Kiệt', '2014-12-26', NULL, 'Con'),

('30000000-0000-4000-8000-000000000025', '20000000-0000-4000-8000-000000000012', 'Mai Xuân Trường', '1984-01-29', '900000000025', 'Chủ hộ'),
('30000000-0000-4000-8000-000000000026', '20000000-0000-4000-8000-000000000012', 'Lý Thanh Vân', '1986-02-28', '900000000026', 'Vợ/chồng'),
('30000000-0000-4000-8000-000000000027', '20000000-0000-4000-8000-000000000012', 'Mai An Nhiên', '2013-03-31', NULL, 'Con');

-- 4. Khoan thu
INSERT IGNORE INTO fees
    (id, name, normalized_name, type, rate, start_period, end_period, note)
VALUES
('FEE-MANAGEMENT', 'Phí quản lý mẫu', 'phi quan ly mau',
 'required', 15000, '2026-12', '2027-12',
 'Dữ liệu mô phỏng, mức tính theo m²'),

('FEE-SERVICE', 'Phí dịch vụ chung mẫu', 'phi dich vu chung mau',
 'required', 3000, '2026-12', '2027-12',
 'Dữ liệu mô phỏng, mức tính theo m²'),

('FEE-COMMUNITY', 'Đóng góp cộng đồng mẫu', 'dong gop cong dong mau',
 'voluntary', NULL, '2026-12', NULL,
 'Khoản thu tự nguyện mô phỏng');

-- 5. Tao bang phi thang 2026-12
INSERT IGNORE INTO fee_sheets (period, created_by)
VALUES ('2026-12', '10000000-0000-4000-8000-000000000001');

-- 6. Chi tiet cac khoan thu trong bang phi
INSERT IGNORE INTO fee_sheet_items
    (id, period, fee_id, fee_name, rate)
VALUES
('40000000-0000-4000-8000-000000000001',
 '2026-12', 'FEE-MANAGEMENT', 'Phí quản lý mẫu', 15000),

('40000000-0000-4000-8000-000000000002',
 '2026-12', 'FEE-SERVICE', 'Phí dịch vụ chung mẫu', 3000);

-- 7. Cong no cho 12 ho, moi ho co 2 khoan thu bat buoc
-- Theo buildSheetData() hien tai: amount = area * rate.
INSERT IGNORE INTO charges
    (id, period, household_id, fee_id, apartment_number, head_name, area, amount)
SELECT
    UUID(),
    '2026-12',
    h.id,
    f.fee_id,
    h.apartment_number,
    h.head_name,
    h.area,
    ROUND(h.area * f.rate)
FROM households h
CROSS JOIN (
    SELECT fee_id, rate
    FROM fee_sheet_items
    WHERE period = '2026-12'
    AND fee_id IN ('FEE-MANAGEMENT', 'FEE-SERVICE')
) f
WHERE h.apartment_number IN (
    'A-101', 'A-102', 'A-201', 'A-202',
    'B-101', 'B-102', 'B-201', 'B-202',
    'C-101', 'C-102', 'C-201', 'C-202'
);

-- 8. Bien lai mau: A-101 da dong phi quan ly
INSERT IGNORE INTO receipts
    (id, charge_id, collector_id, collector_username, collector_name, method)
SELECT
    '60000000-0000-4000-8000-000000000001',
    c.id,
    a.id,
    a.username,
    a.name,
    'Tiền mặt'
FROM charges c
JOIN accounts a
    ON a.id = '10000000-0000-4000-8000-000000000003'
WHERE c.period = '2026-12'
  AND c.apartment_number = 'A-101'
  AND c.fee_id = 'FEE-MANAGEMENT'
LIMIT 1;

COMMIT;
