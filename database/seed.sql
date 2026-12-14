-- Dữ liệu mẫu. Mật khẩu mọi tài khoản: 123456
BEGIN;

INSERT INTO branch (branch_name, address, phone_number) VALUES
 ('PetCareX Quận 1', '12 Lê Lợi, Q.1, TP.HCM', '028 3822 0001'),
 ('PetCareX Thủ Đức', '45 Võ Văn Ngân, TP. Thủ Đức', '028 3896 0002');

INSERT INTO app_user (username, password)
SELECT u, '$2b$10$JSXIVvHiH43BK.EnILFW1ubR1MYgTT4W.O3WNai4szGmnP4Ylhqz.'
FROM unnest(ARRAY['manager1','reception1','doctor1','doctor2','sales1','manager2','doctor3',
                  'customer1','customer2']) AS u;

INSERT INTO staff (username, full_name, email, phone_number, gender, position, specialization, salary, branch_id) VALUES
 ('manager1',   'Trần Quản Lý',   'manager1@petcare.vn',   '0901000001', 'M', 'Branch Manager', NULL,          25000000, 1),
 ('reception1', 'Lê Lễ Tân',      'reception1@petcare.vn', '0901000002', 'F', 'Receptionist',   NULL,          9000000,  1),
 ('doctor1',    'BS. Nguyễn An',  'doctor1@petcare.vn',    '0901000003', 'M', 'Doctor',         'Nội khoa',    20000000, 1),
 ('doctor2',    'BS. Phạm Bình',  'doctor2@petcare.vn',    '0901000004', 'F', 'Doctor',         'Ngoại khoa',  20000000, 1),
 ('sales1',     'Võ Bán Hàng',    'sales1@petcare.vn',     '0901000005', 'F', 'Sales Staff',    NULL,          8000000,  1),
 ('manager2',   'Đỗ Quản Lý',     'manager2@petcare.vn',   '0901000006', 'M', 'Branch Manager', NULL,          25000000, 2),
 ('doctor3',    'BS. Hồ Châu',    'doctor3@petcare.vn',    '0901000007', 'M', 'Doctor',         'Da liễu',     20000000, 2);

INSERT INTO customer (username, full_name, email, phone_number, gender, date_of_birth, cccd, membership_level) VALUES
 ('customer1', 'Nguyễn Khách Hàng', 'customer1@gmail.com', '0912000001', 'M', '1995-05-20', '079095000001', 'Basic'),
 ('customer2', 'Trần Thị Mèo',      'customer2@gmail.com', '0912000002', 'F', '1998-08-08', '079098000002', 'Basic');

INSERT INTO pet (owner_username, name, species, breed, sex, day_born, weight, health_status) VALUES
 ('customer1', 'Lucky', 'Chó', 'Poodle',  'Đực', '2021-03-01', 5.2, 'Khoẻ mạnh'),
 ('customer1', 'Mimi',  'Mèo', 'Anh lông ngắn', 'Cái', '2022-07-15', 3.8, 'Khoẻ mạnh'),
 ('customer2', 'Bông',  'Chó', 'Corgi',   'Cái', '2020-11-11', 11.0, 'Dị ứng nhẹ');

INSERT INTO service (service_name, description, base_price) VALUES
 ('Khám tổng quát', 'Khám sức khoẻ định kỳ',       200000),
 ('Tiêm phòng',     'Tiêm vaccine theo lịch',       150000),
 ('Spa & tắm',      'Tắm, cắt tỉa lông',            250000),
 ('Phẫu thuật nhỏ', 'Triệt sản, khâu vết thương',  1500000);

INSERT INTO branch_service (branch_id, service_id) VALUES (1,1),(1,2),(1,3),(1,4),(2,1),(2,2),(2,3);

INSERT INTO medicine (medicine_name, form, unit, description, selling_price, stock_quantity) VALUES
 ('Amoxicillin 250mg', 'Viên nén', 'viên', 'Kháng sinh phổ rộng', 5000, 500),
 ('Meloxicam 1.5mg/ml', 'Dung dịch', 'ml', 'Giảm đau, kháng viêm', 12000, 200),
 ('Drontal Plus', 'Viên nén', 'viên', 'Tẩy giun', 35000, 120);

INSERT INTO product (product_name, product_type, description, selling_price, stock_quantity) VALUES
 ('Royal Canin Mini Adult 2kg', 'Thức ăn', 'Thức ăn hạt cho chó nhỏ', 450000, 40),
 ('Whiskas cá ngừ 1.2kg',       'Thức ăn', 'Thức ăn hạt cho mèo',     180000, 60),
 ('Vòng cổ chống ve',           'Phụ kiện', 'Hiệu quả 8 tháng',        320000, 25),
 ('Cát vệ sinh 10L',            'Vệ sinh',  'Cát đậu nành',            150000, 0);

INSERT INTO vaccine (vaccine_name, vaccine_type, dosage, manufacturer, production_date, expiry_date, price) VALUES
 ('Vanguard Plus 5/L', 'Đa giá (chó)', '1ml', 'Zoetis',   '2026-01-01', '2028-01-01', 250000),
 ('Rabisin',           'Dại',          '1ml', 'Boehringer','2026-02-01', '2028-02-01', 120000),
 ('Felocell 4',        'Đa giá (mèo)', '1ml', 'Zoetis',   '2024-01-01', '2025-01-01', 230000);

INSERT INTO vaccination_package (package_name, duration_months, discount_percentage) VALUES
 ('Gói tiêm cơ bản cho chó', 12, 10);
INSERT INTO package_vaccine (package_id, vaccine_id, dose_order, interval_days, required) VALUES
 (1, 1, 1, 0, TRUE), (1, 1, 2, 21, TRUE), (1, 2, 3, 30, TRUE);
INSERT INTO pet_vaccination_package (pet_id, package_id, start_date, end_date, status) VALUES
 (1, 1, CURRENT_DATE - 30, CURRENT_DATE + 335, 'Active');

-- Lịch hẹn: 1 đã hoàn thành (có bệnh án + hoá đơn), 1 hôm nay, 1 sắp tới chưa gán bác sĩ
INSERT INTO appointment (appointment_date, appointment_time, status, pet_id, branch_id, username, staff_username) VALUES
 (CURRENT_DATE - 10, '09:00', 'Scheduled', 1, 1, 'customer1', 'doctor1'),
 (CURRENT_DATE,      '10:00', 'Confirmed', 2, 1, 'customer1', 'doctor1'),
 (CURRENT_DATE + 3,  '14:00', 'Scheduled', 3, 1, 'customer2', NULL);
INSERT INTO appointment_service (appointment_id, service_id, unit_price) VALUES
 (1, 1, 200000), (1, 2, 150000), (2, 1, 200000), (3, 3, 250000);

INSERT INTO medical_examination (pet_id, appointment_id, staff_username, examination_date, symptoms, diagnosis, re_examination_date)
VALUES (1, 1, 'doctor1', CURRENT_DATE - 10, 'Ho, bỏ ăn', 'Viêm đường hô hấp nhẹ', CURRENT_DATE + 4);
INSERT INTO prescription (examination_id) VALUES (1);
INSERT INTO prescription_item (prescription_id, medicine_id, quantity, dosage) VALUES (1, 1, 10, '2 viên/ngày sau ăn');
UPDATE appointment SET status = 'Completed' WHERE appointment_id = 1;   -- trigger sinh hoá đơn

INSERT INTO vaccination (pet_id, staff_username, vaccination_date, dosage) VALUES (1, 'doctor1', CURRENT_DATE - 30, '1ml');
INSERT INTO vaccine_vaccination (vaccination_id, vaccine_id) VALUES (1, 1);

COMMIT;
