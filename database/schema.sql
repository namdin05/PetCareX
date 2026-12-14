SET client_min_messages = warning;
-- =====================================================================
-- PetCare (PetCareX schema) - PostgreSQL
-- Schema được dựng lại từ các truy vấn trong code PetCareX.
-- Chạy:  psql "$DATABASE_URL" -f database/schema.sql
--        psql "$DATABASE_URL" -f database/seed.sql   (dữ liệu mẫu)
-- =====================================================================

DROP TABLE IF EXISTS invoice_product, invoice, pet_vaccination_package, package_vaccine,
    vaccination_package, vaccine_vaccination, vaccination, vaccine, product,
    prescription_item, prescription, medical_examination, medicine,
    appointment_service, appointment, branch_service, service, pet, staff,
    customer, app_user, branch CASCADE;

-- ---------------------------------------------------------------------
-- Chi nhánh & tài khoản
-- ---------------------------------------------------------------------
CREATE TABLE branch (
    branch_id     SERIAL PRIMARY KEY,
    branch_name   VARCHAR(100) NOT NULL UNIQUE,
    address       VARCHAR(255),
    phone_number  VARCHAR(20),
    open_time     TIME DEFAULT '08:00',
    close_time    TIME DEFAULT '20:00'
);

CREATE TABLE app_user (
    username    VARCHAR(50) PRIMARY KEY,
    password    VARCHAR(255) NOT NULL,          -- bcrypt hash
    created_at  TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE customer (
    username             VARCHAR(50) PRIMARY KEY REFERENCES app_user(username) ON DELETE CASCADE,
    full_name            VARCHAR(100) NOT NULL,
    email                VARCHAR(100) UNIQUE,
    phone_number         VARCHAR(20),
    gender               CHAR(1) CHECK (gender IN ('M', 'F')),
    date_of_birth        DATE,
    cccd                 VARCHAR(20) UNIQUE,
    address              VARCHAR(255),
    membership_level     VARCHAR(20) NOT NULL DEFAULT 'Basic'
                         CHECK (membership_level IN ('Basic', 'Friendly', 'VIP')),
    loyalty_points       INT NOT NULL DEFAULT 0 CHECK (loyalty_points >= 0),
    total_spending_year  NUMERIC(14, 2) NOT NULL DEFAULT 0
);

CREATE TABLE staff (
    username        VARCHAR(50) PRIMARY KEY REFERENCES app_user(username) ON DELETE CASCADE,
    full_name       VARCHAR(100) NOT NULL,
    email           VARCHAR(100) UNIQUE,
    phone_number    VARCHAR(20),
    gender          CHAR(1) CHECK (gender IN ('M', 'F')),
    date_of_birth   DATE,
    position        VARCHAR(30) NOT NULL
                    CHECK (position IN ('Branch Manager', 'Receptionist', 'Doctor', 'Sales Staff')),
    specialization  VARCHAR(100),
    salary          NUMERIC(14, 2),
    hire_date       DATE DEFAULT CURRENT_DATE,
    status          VARCHAR(20) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive')),
    branch_id       INT NOT NULL REFERENCES branch(branch_id)
);

-- ---------------------------------------------------------------------
-- Thú cưng, dịch vụ, lịch hẹn
-- ---------------------------------------------------------------------
CREATE TABLE pet (
    pet_id          SERIAL PRIMARY KEY,
    owner_username  VARCHAR(50) NOT NULL REFERENCES customer(username) ON DELETE CASCADE,
    name            VARCHAR(100) NOT NULL,
    species         VARCHAR(50) NOT NULL,
    breed           VARCHAR(100),
    sex             VARCHAR(10),
    day_born        DATE,
    weight          NUMERIC(6, 2),
    health_status   VARCHAR(255),
    notes           TEXT
);

CREATE TABLE service (
    service_id    SERIAL PRIMARY KEY,
    service_name  VARCHAR(100) NOT NULL UNIQUE,
    description   TEXT,
    base_price    NUMERIC(14, 2) NOT NULL CHECK (base_price >= 0)
);

CREATE TABLE branch_service (
    branch_id   INT REFERENCES branch(branch_id) ON DELETE CASCADE,
    service_id  INT REFERENCES service(service_id) ON DELETE CASCADE,
    PRIMARY KEY (branch_id, service_id)
);

CREATE TABLE appointment (
    appointment_id    SERIAL PRIMARY KEY,
    appointment_date  DATE NOT NULL,
    appointment_time  TIME NOT NULL,
    status            VARCHAR(20) NOT NULL DEFAULT 'Scheduled'
                      CHECK (status IN ('Scheduled', 'Confirmed', 'Completed', 'Cancelled', 'Need re-exam')),
    note              TEXT,
    pet_id            INT NOT NULL REFERENCES pet(pet_id),
    branch_id         INT NOT NULL REFERENCES branch(branch_id),
    username          VARCHAR(50) NOT NULL REFERENCES customer(username),   -- khách đặt lịch
    staff_username    VARCHAR(50) REFERENCES staff(username),               -- bác sĩ phụ trách
    created_at        TIMESTAMP NOT NULL DEFAULT NOW()
);

-- Một bác sĩ không thể có 2 lịch (chưa huỷ) cùng ngày giờ
CREATE UNIQUE INDEX ux_appointment_doctor_slot
    ON appointment (staff_username, appointment_date, appointment_time)
    WHERE staff_username IS NOT NULL AND status <> 'Cancelled';

CREATE TABLE appointment_service (
    appointment_id  INT REFERENCES appointment(appointment_id) ON DELETE CASCADE,
    service_id      INT REFERENCES service(service_id),
    unit_price      NUMERIC(14, 2) NOT NULL,          -- giá chốt tại thời điểm đặt
    line_discount   NUMERIC(14, 2) NOT NULL DEFAULT 0,
    line_total      NUMERIC(14, 2) GENERATED ALWAYS AS (unit_price - line_discount) STORED,
    PRIMARY KEY (appointment_id, service_id)
);

-- ---------------------------------------------------------------------
-- Khám bệnh & kê toa
-- ---------------------------------------------------------------------
CREATE TABLE medicine (
    medicine_id     SERIAL PRIMARY KEY,
    medicine_name   VARCHAR(100) NOT NULL UNIQUE,
    form            VARCHAR(50),
    unit            VARCHAR(20) DEFAULT 'viên',
    description     TEXT,
    selling_price   NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (selling_price >= 0),
    stock_quantity  INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0)
);

CREATE TABLE medical_examination (
    examination_id       SERIAL PRIMARY KEY,
    pet_id               INT NOT NULL REFERENCES pet(pet_id),
    appointment_id       INT REFERENCES appointment(appointment_id),
    staff_username       VARCHAR(50) NOT NULL REFERENCES staff(username),
    examination_date     DATE NOT NULL DEFAULT CURRENT_DATE,
    symptoms             TEXT,
    diagnosis            TEXT,
    re_examination_date  DATE
);

CREATE TABLE prescription (
    prescription_id  SERIAL PRIMARY KEY,
    examination_id   INT NOT NULL UNIQUE REFERENCES medical_examination(examination_id) ON DELETE CASCADE,
    created_at       TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE prescription_item (
    prescription_id  INT REFERENCES prescription(prescription_id) ON DELETE CASCADE,
    medicine_id      INT REFERENCES medicine(medicine_id),
    quantity         INT NOT NULL CHECK (quantity > 0),
    dosage           VARCHAR(255),
    PRIMARY KEY (prescription_id, medicine_id)
);

-- ---------------------------------------------------------------------
-- Sản phẩm, vaccine, gói tiêm
-- ---------------------------------------------------------------------
CREATE TABLE product (
    product_id      SERIAL PRIMARY KEY,
    product_name    VARCHAR(100) NOT NULL,
    product_type    VARCHAR(50),
    description     TEXT,
    selling_price   NUMERIC(14, 2) NOT NULL CHECK (selling_price >= 0),
    stock_quantity  INT NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0)
);

CREATE TABLE vaccine (
    vaccine_id       SERIAL PRIMARY KEY,
    vaccine_name     VARCHAR(100) NOT NULL,
    vaccine_type     VARCHAR(50),
    dosage           VARCHAR(50),
    manufacturer     VARCHAR(100),
    production_date  DATE,
    expiry_date      DATE,
    price            NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (price >= 0)
);

CREATE TABLE vaccination (
    vaccination_id    SERIAL PRIMARY KEY,
    pet_id            INT NOT NULL REFERENCES pet(pet_id),
    staff_username    VARCHAR(50) NOT NULL REFERENCES staff(username),
    vaccination_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    dosage            VARCHAR(50)
);

CREATE TABLE vaccine_vaccination (
    vaccination_id  INT REFERENCES vaccination(vaccination_id) ON DELETE CASCADE,
    vaccine_id      INT REFERENCES vaccine(vaccine_id),
    PRIMARY KEY (vaccination_id, vaccine_id)
);

CREATE TABLE vaccination_package (
    package_id           SERIAL PRIMARY KEY,
    package_name         VARCHAR(100) NOT NULL,
    duration_months      INT NOT NULL DEFAULT 12,
    discount_percentage  NUMERIC(5, 2) NOT NULL DEFAULT 0 CHECK (discount_percentage BETWEEN 0 AND 100)
);

CREATE TABLE package_vaccine (
    package_id     INT REFERENCES vaccination_package(package_id) ON DELETE CASCADE,
    vaccine_id     INT REFERENCES vaccine(vaccine_id),
    dose_order     INT NOT NULL,
    interval_days  INT NOT NULL DEFAULT 0,
    required       BOOLEAN NOT NULL DEFAULT TRUE,
    PRIMARY KEY (package_id, dose_order)
);

CREATE TABLE pet_vaccination_package (
    pet_id      INT REFERENCES pet(pet_id) ON DELETE CASCADE,
    package_id  INT REFERENCES vaccination_package(package_id),
    start_date  DATE NOT NULL DEFAULT CURRENT_DATE,
    end_date    DATE,
    status      VARCHAR(20) NOT NULL DEFAULT 'Active' CHECK (status IN ('Active', 'Completed', 'Cancelled')),
    PRIMARY KEY (pet_id, package_id, start_date)
);

-- ---------------------------------------------------------------------
-- Hoá đơn (dịch vụ khám theo lịch hẹn HOẶC mua sản phẩm)
-- ---------------------------------------------------------------------
CREATE TABLE invoice (
    invoice_id             SERIAL PRIMARY KEY,
    invoice_date           TIMESTAMP NOT NULL DEFAULT NOW(),
    appointment_id         INT UNIQUE REFERENCES appointment(appointment_id),
    username               VARCHAR(50) NOT NULL REFERENCES customer(username),
    staff_username         VARCHAR(50) REFERENCES staff(username),   -- nhân viên xử lý
    total_price            NUMERIC(14, 2) NOT NULL DEFAULT 0,
    discount               NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (discount >= 0),  -- số tiền giảm
    loyalty_points_earned  INT NOT NULL DEFAULT 0,
    payment_method         VARCHAR(20) CHECK (payment_method IN ('Cash', 'Card', 'Transfer')),
    payment_status         VARCHAR(20) NOT NULL DEFAULT 'Pending'
                           CHECK (payment_status IN ('Pending', 'Paid', 'Cancelled')),
    payment_date           TIMESTAMP
);

CREATE TABLE invoice_product (
    invoice_id   INT REFERENCES invoice(invoice_id) ON DELETE CASCADE,
    product_id   INT REFERENCES product(product_id),
    quantity     INT NOT NULL CHECK (quantity > 0),
    unit_price   NUMERIC(14, 2) NOT NULL DEFAULT 0,
    line_total   NUMERIC(14, 2) GENERATED ALWAYS AS (quantity * unit_price) STORED,
    PRIMARY KEY (invoice_id, product_id)
);

-- =====================================================================
-- TRIGGERS - nghiệp vụ nằm ở database
-- =====================================================================

-- 1. Chỉ Doctor mới được khám / tiêm
CREATE OR REPLACE FUNCTION fn_validate_doctor() RETURNS TRIGGER AS $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM staff WHERE username = NEW.staff_username AND position = 'Doctor') THEN
        RAISE EXCEPTION 'Chỉ bác sĩ mới được thực hiện thao tác này (%).', NEW.staff_username;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_examination BEFORE INSERT OR UPDATE ON medical_examination
    FOR EACH ROW EXECUTE FUNCTION fn_validate_doctor();
CREATE TRIGGER trg_validate_vaccination BEFORE INSERT OR UPDATE ON vaccination
    FOR EACH ROW EXECUTE FUNCTION fn_validate_doctor();

-- 2. Bác sĩ được gán cho lịch hẹn phải là Doctor của đúng chi nhánh
CREATE OR REPLACE FUNCTION fn_validate_appointment_doctor() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.staff_username IS NOT NULL AND NOT EXISTS (
        SELECT 1 FROM staff
        WHERE username = NEW.staff_username AND position = 'Doctor' AND branch_id = NEW.branch_id
    ) THEN
        RAISE EXCEPTION 'Bác sĩ % không thuộc chi nhánh của lịch hẹn.', NEW.staff_username;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_appointment_doctor BEFORE INSERT OR UPDATE ON appointment
    FOR EACH ROW EXECUTE FUNCTION fn_validate_appointment_doctor();

-- 3. Không tiêm vaccine đã hết hạn
CREATE OR REPLACE FUNCTION fn_validate_vaccine_expiry() RETURNS TRIGGER AS $$
DECLARE v_expiry DATE; v_date DATE;
BEGIN
    SELECT expiry_date INTO v_expiry FROM vaccine WHERE vaccine_id = NEW.vaccine_id;
    SELECT vaccination_date INTO v_date FROM vaccination WHERE vaccination_id = NEW.vaccination_id;
    IF v_expiry IS NOT NULL AND v_expiry < v_date THEN
        RAISE EXCEPTION 'Vaccine đã hết hạn sử dụng (%).', v_expiry;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_validate_vaccine_expiry BEFORE INSERT ON vaccine_vaccination
    FOR EACH ROW EXECUTE FUNCTION fn_validate_vaccine_expiry();

-- 4. Kê toa: trừ tồn kho thuốc
CREATE OR REPLACE FUNCTION fn_prescription_stock() RETURNS TRIGGER AS $$
BEGIN
    UPDATE medicine SET stock_quantity = stock_quantity - NEW.quantity
    WHERE medicine_id = NEW.medicine_id;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_prescription_stock AFTER INSERT ON prescription_item
    FOR EACH ROW EXECUTE FUNCTION fn_prescription_stock();

-- 5. Dòng hoá đơn sản phẩm: chốt đơn giá theo giá bán hiện tại
CREATE OR REPLACE FUNCTION fn_invoice_product_price() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.unit_price IS NULL OR NEW.unit_price = 0 THEN
        SELECT selling_price INTO NEW.unit_price FROM product WHERE product_id = NEW.product_id;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_invoice_product_price BEFORE INSERT ON invoice_product
    FOR EACH ROW EXECUTE FUNCTION fn_invoice_product_price();

-- 6. Khám xong (Completed / Need re-exam) -> tự sinh hoá đơn dịch vụ (Pending)
CREATE OR REPLACE FUNCTION fn_appointment_completed() RETURNS TRIGGER AS $$
BEGIN
    IF NEW.status IN ('Completed', 'Need re-exam')
       AND OLD.status NOT IN ('Completed', 'Need re-exam')
       AND NOT EXISTS (SELECT 1 FROM invoice WHERE appointment_id = NEW.appointment_id) THEN
        INSERT INTO invoice (appointment_id, username, total_price, payment_status)
        SELECT NEW.appointment_id, NEW.username, COALESCE(SUM(line_total), 0), 'Pending'
        FROM appointment_service WHERE appointment_id = NEW.appointment_id;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_appointment_completed AFTER UPDATE OF status ON appointment
    FOR EACH ROW EXECUTE FUNCTION fn_appointment_completed();

-- 7. Hoá đơn chuyển sang Paid -> tính tổng (hoá đơn sản phẩm), trừ kho,
--    cộng điểm (1 điểm / 50.000đ), cộng chi tiêu năm, nâng hạng thành viên
CREATE OR REPLACE FUNCTION fn_invoice_paid() RETURNS TRIGGER AS $$
DECLARE v_net NUMERIC(14, 2); v_points INT;
BEGIN
    IF NEW.payment_status = 'Paid' AND OLD.payment_status IS DISTINCT FROM 'Paid' THEN
        IF EXISTS (SELECT 1 FROM invoice_product WHERE invoice_id = NEW.invoice_id) THEN
            SELECT SUM(line_total) INTO NEW.total_price FROM invoice_product WHERE invoice_id = NEW.invoice_id;

            UPDATE product p SET stock_quantity = p.stock_quantity - ip.quantity
            FROM invoice_product ip
            WHERE ip.invoice_id = NEW.invoice_id AND ip.product_id = p.product_id;
        END IF;

        v_net := GREATEST(NEW.total_price - NEW.discount, 0);
        v_points := FLOOR(v_net / 50000);
        NEW.loyalty_points_earned := v_points;
        NEW.payment_date := COALESCE(NEW.payment_date, NOW());

        UPDATE customer SET
            loyalty_points = loyalty_points + v_points,
            total_spending_year = total_spending_year + v_net,
            membership_level = CASE
                WHEN total_spending_year + v_net >= 12000000 THEN 'VIP'
                WHEN total_spending_year + v_net >= 5000000 THEN 'Friendly'
                ELSE membership_level END
        WHERE username = NEW.username;
    END IF;
    RETURN NEW;
END $$ LANGUAGE plpgsql;

CREATE TRIGGER trg_invoice_paid BEFORE UPDATE OF payment_status ON invoice
    FOR EACH ROW EXECUTE FUNCTION fn_invoice_paid();
