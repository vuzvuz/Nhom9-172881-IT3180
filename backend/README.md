# BlueMoon Backend (Sprint 1 + Sprint 2 + Sprint 3 · RBAC)

Backend Node.js + Express + MySQL cho hệ thống quản lý chung cư BlueMoon (`Nhom9-172881-IT3180`):
- **Sprint 1:** Hộ gia đình (`is_active`), nhân khẩu (`UNIQUE` CCCD, `is_residing` đánh dấu chuyển đi), đăng nhập/đổi mật khẩu và phân quyền RBAC 3 vai trò (`ADMIN`, `MANAGER`, `TREASURER`).
- **Sprint 2:** Danh mục khoản thu (US-04), tự động lập bảng thu phí hằng tháng (US-05), xác nhận thanh toán tiền mặt & Audit Log (US-06).
- **Sprint 3:** Quản lý biến động tạm trú/tạm vắng (US-03) và báo cáo thống kê thu phí & công nợ (US-07).

## Yêu cầu

- Node.js 18 trở lên (khuyến nghị Node.js 20+)
- MySQL 8 (đang chạy ở `localhost:3306`)

## Cài đặt và chạy

### 1. Cài thư viện

```bash
cd backend
npm ci
```

### 2. Tạo database

Nạp `database/schema.sql` với `utf8mb4` để các giá trị tiếng Việt (`'Tiền mặt'`, `'Chủ hộ'`, ...) được lưu chính xác:

```bash
mysql -u root -p --default-character-set=utf8mb4 < database/schema.sql
```

Database được tạo tên là `bluemoon` gồm đầy đủ các bảng: `households`, `residents`, `accounts`, `fees`, `fee_sheets`, `fee_sheet_items`, `charges`, `receipts`, `audit_logs`, `residency_records` (và `sessions` tự tạo khi server chạy).

### 3. Tạo file `.env`

Tạo `backend/.env` (không commit file này):

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=mat_khau_mysql_cua_ban
DB_NAME=bluemoon

SESSION_SECRET=mot_chuoi_ngau_nhien_dai
```

### 4. Tạo tài khoản mẫu theo 3 vai trò

```bash
node database/createAccount.js admin "BlueMoon123!" "Quản trị viên" admin
node database/createAccount.js manager "Manager123!" "Ban quản trị" manager
node database/createAccount.js treasurer "Treasurer123!" "Thủ quỹ" treasurer
```

### 5. Chạy test và server

```bash
npm test
npm run dev
```

Kiểm tra nhanh: `GET http://localhost:5000/api/health`.

## Danh sách API & Phân quyền RBAC

Vai trò trả về từ `/api/auth/login` và `/api/auth/session` được chuẩn hóa chữ hoa (`ADMIN`, `MANAGER`, `TREASURER`) khớp Frontend `IT3180`. Với `TREASURER`, tên chủ hộ (`headName`) được ẩn ở các endpoint tài chính và không tìm kiếm theo `headName`.

### Xác thực & Hệ thống

| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/health` | Kiểm tra server | Công khai |
| POST | `/api/auth/login` | Đăng nhập (`username`, `password`) → `{ username, name, role }` | Công khai |
| GET | `/api/auth/session` | Lấy phiên hiện tại → `{ username, name, role }` | Đã đăng nhập |
| POST | `/api/auth/logout` | Đăng xuất (`204`) | Công khai |
| POST | `/api/auth/change-password` | Đổi mật khẩu (`204`) | Cả 3 role |

### Sprint 1 — Hộ gia đình & Nhân khẩu

| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/households` | Danh sách hộ đang hoạt động (`?q=&includeInactive=true`) | `ADMIN`, `MANAGER` |
| POST | `/api/households` | Thêm hộ gia đình | `ADMIN`, `MANAGER` |
| PATCH | `/api/households/:id/status` | Bật/tắt trạng thái hộ (`{ isActive }`) + Audit Log | `ADMIN`, `MANAGER` |
| GET | `/api/residents` | Danh sách nhân khẩu (`?householdId=&includeMovedOut=false`), kèm `isResiding` & `residencyStatus` | `ADMIN`, `MANAGER` |
| POST | `/api/residents` | Thêm nhân khẩu (`nationalId` rỗng lưu `NULL`, bắt trùng `409`) | `ADMIN`, `MANAGER` |
| PUT | `/api/residents/:id` | Sửa nhân khẩu | `ADMIN`, `MANAGER` |
| PATCH | `/api/residents/:id/move-out` | Đánh dấu đã chuyển đi (`is_residing = 0`) + Audit Log | `ADMIN`, `MANAGER` |
| PATCH | `/api/residents/:id/residing` | Cập nhật trạng thái cư trú (`{ isResiding }`) + Audit Log | `ADMIN`, `MANAGER` |

### Sprint 2 — Danh mục khoản thu, Bảng phí tháng & Thu tiền

| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/fees` | Danh mục khoản thu (`?q=&type=`) | `ADMIN`, `TREASURER` |
| POST | `/api/fees` | Tạo khoản thu (`name`, `type`, `rate`, `start`, `end`, `note`) | `ADMIN`, `TREASURER` |
| PATCH | `/api/fees/:id` | Cập nhật khoản thu | `ADMIN`, `TREASURER` |
| POST | `/api/fee-sheets/preview` | Xem trước bảng phí tháng (`period`) | `ADMIN`, `TREASURER` |
| POST | `/api/fee-sheets` | Lập bảng phí tháng chính thức (`period`) cho các hộ `is_active = 1` | `ADMIN`, `TREASURER` |
| GET | `/api/fee-sheets/:period` | Lấy bảng phí tháng đã lập | `ADMIN`, `TREASURER` |
| GET | `/api/charges` | Danh sách dòng phải thu (`?period=&q=&status=`) | `ADMIN`, `TREASURER` |
| POST | `/api/charges/:id/receipt` | Xác nhận thu tiền mặt (`method`) + ghi Audit Log | `ADMIN`, `TREASURER` |

### Sprint 3 — Tạm trú / Tạm vắng & Báo cáo thống kê

| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/residency-records` | Danh sách tạm trú/tạm vắng (`?q=&type=&term=&from=&to=`) | `ADMIN`, `MANAGER` |
| GET | `/api/residency-records/:id` | Chi tiết một hồ sơ cư trú | `ADMIN`, `MANAGER` |
| POST | `/api/residency-records` | Đăng ký tạm trú/tạm vắng (`requestId` idempotent, chặn chồng lấn & chặn người đã chuyển đi) | `ADMIN`, `MANAGER` |
| GET | `/api/reports/fees` | Báo cáo thu phí (`?mode=month\|range&period=&from=&to=&feeId=&q=&status=`) | `ADMIN`, `TREASURER` |
| GET | `/api/reports/debts` | Báo cáo công nợ (`?mode=month\|range&period=&from=&to=&feeId=&q=`) | `ADMIN`, `TREASURER` |

### Mã lỗi chuẩn

| Mã | Ý nghĩa |
|---|---|
| 400 | Tham số truy vấn/lọc không hợp lệ |
| 401 | Chưa đăng nhập, phiên hết hạn hoặc sai thông tin đăng nhập |
| 403 | Tài khoản bị khóa hoặc không đủ quyền (RBAC) |
| 404 | Không tìm thấy bản ghi |
| 409 | Trùng số căn hộ, trùng CCCD, trùng tên khoản thu, kỳ đã lập bảng, đã thu tiền, chồng lấn cư trú hoặc nhân khẩu đã chuyển đi |
| 422 | Dữ liệu gửi lên không hợp lệ |

Định dạng lỗi: `{ "message": "...", "fields": { "tenTruong": "..." } }`.
