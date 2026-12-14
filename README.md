# PetCare - Hệ thống quản lý chuỗi phòng khám thú cưng

PetCare là ứng dụng web quản lý chuỗi phòng khám thú cưng nhiều chi nhánh: đặt lịch khám, khám bệnh và kê toa,
tiêm phòng theo gói, bán sản phẩm, hoá đơn, tích điểm thành viên và báo cáo doanh thu.

Repo này là kết quả gộp hai dự án:

- **PetCareX**: phần database (schema nhiều chi nhánh, trigger nghiệp vụ) và các vai trò nhân viên. **Schema của PetCareX là chuẩn.**
- **PET-CARE / PetCareUS**: tài liệu SDLC (`docs/`, `pa/`), cấu hình deploy, và các tính năng admin/khách hàng đã được
  chuyển sang schema PetCareX (quản lý thú cưng, lịch hẹn, hoá đơn, nhân viên, dịch vụ, thống kê, quên mật khẩu, hồ sơ cá nhân).

Lịch sử commit của cả hai repo vẫn được giữ trong git.

## Vai trò & chức năng

| Vai trò | Đăng nhập vào | Chức năng chính |
|---------|---------------|-----------------|
| Khách hàng | `/customer` | Quản lý thú cưng; đặt lịch theo chi nhánh/dịch vụ/bác sĩ; xem, huỷ lịch hẹn; xem bệnh án, toa thuốc; thanh toán hoá đơn; mua sản phẩm; hạng thành viên & điểm; lịch bác sĩ |
| Bác sĩ | `/doctor` | Lịch khám (tất cả / hôm nay); khám bệnh + kê toa trong một bước; hồ sơ & lịch sử thú cưng; cập nhật cân nặng/sức khoẻ; tiêm phòng theo gói; tra cứu thuốc |
| Lễ tân | `/receptionist` | Tổng quan trong ngày; quản lý lịch hẹn của chi nhánh, đặt lịch hộ khách, gán bác sĩ, đổi giờ, huỷ; nhận và thu tiền hoá đơn dịch vụ (giảm giá, phương thức thanh toán) |
| Nhân viên bán hàng | `/saler` | Tổng quan kho (sắp hết hàng, vaccine sắp hết hạn); đơn hàng của chi nhánh; thêm/sửa sản phẩm, thuốc, vaccine |
| Quản lý chi nhánh | `/manager` | Tổng quan chi nhánh; lịch hẹn; khách hàng; nhân viên (thêm/sửa/khoá, đặt lại mật khẩu); dịch vụ (thêm/sửa, bật/tắt tại chi nhánh); hoá đơn; doanh thu theo tháng/dịch vụ/bác sĩ + xuất CSV |

Tất cả vai trò đều có trang **Hồ sơ cá nhân** (`/profile`) để sửa thông tin và đổi mật khẩu.

## Nghiệp vụ trong database (trigger)

`database/schema.sql` chứa các trigger:

- Chỉ nhân viên có chức vụ Doctor mới được khám / tiêm; bác sĩ được gán cho lịch hẹn phải thuộc đúng chi nhánh.
- Một bác sĩ không thể có hai lịch hẹn (chưa huỷ) cùng ngày giờ.
- Không tiêm vaccine đã hết hạn.
- Kê toa tự trừ tồn kho thuốc.
- Khám xong (Completed / Need re-exam) tự sinh hoá đơn dịch vụ theo giá đã chốt lúc đặt lịch.
- Hoá đơn chuyển sang Paid: tính tổng (hoá đơn sản phẩm), trừ kho sản phẩm, cộng điểm (1 điểm / 50.000đ),
  cộng chi tiêu năm, nâng hạng (Friendly từ 5 triệu, VIP từ 12 triệu).

> Repo PetCareX gốc không có file DDL; `schema.sql` được dựng lại từ các truy vấn trong code.
> Nếu bạn đang dùng database PetCareX cũ, hãy so sánh với schema này trước khi chạy (file sẽ **xoá và tạo lại** các bảng).

## Công nghệ

Node.js 18+ (ES Modules), Express 5, express-session, express-handlebars, PostgreSQL + Knex, bcryptjs, Nodemailer,
Bootstrap 5, Bootstrap Icons, Font Awesome, SweetAlert2, Chart.js.

## Cài đặt & chạy

```bash
cd src
npm install
cp .env.example .env      # điền thông tin PostgreSQL (DATABASE_URL hoặc DB_HOST/DB_USER/...)
npm run db:seed           # tạo bảng + trigger + dữ liệu mẫu (npm run db:init: chỉ tạo bảng)
npm run dev               # http://localhost:3000
```

Có thể chạy SQL trực tiếp thay cho `npm run db:seed`:

```bash
psql "$DATABASE_URL" -f database/schema.sql
psql "$DATABASE_URL" -f database/seed.sql
```

### Tài khoản mẫu (mật khẩu: `123456`)

| Tài khoản | Vai trò | Chi nhánh |
|-----------|---------|-----------|
| `manager1` | Quản lý chi nhánh | Quận 1 |
| `reception1` | Lễ tân | Quận 1 |
| `doctor1`, `doctor2` | Bác sĩ | Quận 1 |
| `sales1` | Nhân viên bán hàng | Quận 1 |
| `manager2`, `doctor3` | Quản lý / Bác sĩ | Thủ Đức |
| `customer1`, `customer2` | Khách hàng | - |

Có thể đăng nhập bằng username hoặc email. Mật khẩu được lưu bằng bcrypt; tài khoản cũ còn mật khẩu dạng text
(dữ liệu PetCareX trước đây) vẫn đăng nhập được và sẽ được tự động hash lại ở lần đăng nhập đầu tiên.

## Deploy (Render)

`render.yaml` ở thư mục gốc (`rootDir: src`). Trên Render chọn **New + > Blueprint**, chọn repo, rồi đặt các biến
`DATABASE_URL`, `EMAIL_USER`, `EMAIL_PASS`. `SESSION_SECRET` được sinh tự động và là bắt buộc ở production.
Sau lần deploy đầu, chạy `npm run db:init` (hoặc `db:seed`) một lần với `DATABASE_URL` của production.

## Cấu trúc thư mục

```text
.
|-- database/
|   |-- schema.sql        # bảng + trigger (schema PetCareX)
|   `-- seed.sql          # dữ liệu mẫu
|-- docs/                 # tài liệu SDLC: requirements, analysis-and-design, management, test
|-- pa/                   # các bản nộp PA0-PA3, demo.md, team.md (tài liệu gốc của PET-CARE)
|-- render.yaml
`-- src/
    |-- app.js
    |-- config/           # database.js (DATABASE_URL hoặc DB_*), email.js
    |-- helpers/          # handlebars helpers
    |-- middlewares/      # auth.mdw.js - phân quyền theo vai trò
    |-- models/           # truy vấn Knex theo nghiệp vụ
    |-- routes/           # account, profile, customer, doctor, receptionist, saler, manager
    |-- scripts/          # db-init.js
    |-- static/           # css, hình ảnh
    `-- views/            # layouts (main, staff), partials, vwAccounts, vwCustomer, vwDoctor,
                          # vwReceptionist, vwSaler, vwManager, vwShared
```

## Đóng góp

1. Tạo nhánh từ `main`: `git checkout -b feature/ten-tinh-nang`.
2. Thay đổi schema thì cập nhật `database/schema.sql` (và `seed.sql` nếu cần), ghi rõ trong Pull Request.
3. Kiểm tra thủ công luồng đăng nhập/phân quyền và các trang bị ảnh hưởng trước khi mở Pull Request.
4. Không commit file `.env` hay thông tin đăng nhập thật.

Hiện chưa có bộ test tự động.
