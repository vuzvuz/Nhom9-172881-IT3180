# BlueMoon Backend (Sprint 1 + Sprint 2 · RBAC)

Backend Node.js + Express + MySQL cho hệ thống quản lý chung cư BlueMoon (`Nhom9-172881-IT3180`):
- **Sprint 1:** Hộ gia đình (`is_active`), nhân khẩu (`UNIQUE` CCCD, `is_residing` đánh dấu chuyển đi), đăng nhập/đổi mật khẩu và phân quyền RBAC 3 vai trò (`ADMIN`, `MANAGER`, `TREASURER`).
- **Sprint 2:** Danh mục khoản thu (US-04), tự động lập bảng thu phí hằng tháng (US-05), xác nhận thanh toán tiền mặt & Audit Log (US-06).

## Cài đặt và chạy

```bash
cd backend
npm ci
mysql -u root -p --default-character-set=utf8mb4 < database/schema.sql
```

Tạo `backend/.env` với `DB_NAME=bluemoon`, sau đó tạo tài khoản theo 3 vai trò:

```bash
node database/createAccount.js admin "BlueMoon123!" "Quản trị viên" admin
node database/createAccount.js manager "Manager123!" "Ban quản trị" manager
node database/createAccount.js treasurer "Treasurer123!" "Thủ quỹ" treasurer
```

Chạy test và server:

```bash
npm test
npm run dev
```

## Danh sách API (Sprint 1 – Sprint 2)

| Method | Đường dẫn | Mô tả | Quyền |
|---|---|---|---|
| GET | `/api/health` | Kiểm tra server | Công khai |
| POST | `/api/auth/login` | Đăng nhập → `{ username, name, role }` | Công khai |
| GET | `/api/auth/session` | Lấy phiên hiện tại → `{ username, name, role }` | Đã đăng nhập |
| POST | `/api/auth/logout` | Đăng xuất (`204`) | Công khai |
| POST | `/api/auth/change-password` | Đổi mật khẩu (`204`) | Cả 3 role |
| GET / POST | `/api/households` | Danh sách / thêm hộ gia đình (`is_active = 1`) | `ADMIN`, `MANAGER` |
| PATCH | `/api/households/:id/status` | Bật/tắt trạng thái hộ (`{ isActive }`) + Audit Log | `ADMIN`, `MANAGER` |
| GET / POST / PUT | `/api/residents`, `/api/residents/:id` | Quản lý nhân khẩu (`nationalId` rỗng → `NULL`, trùng `409`) | `ADMIN`, `MANAGER` |
| PATCH | `/api/residents/:id/move-out`, `/residing` | Đánh dấu chuyển đi / khôi phục cư trú + Audit Log | `ADMIN`, `MANAGER` |
| GET / POST / PATCH | `/api/fees`, `/api/fees/:id` | Danh mục khoản thu (Bắt buộc / Tự nguyện) | `ADMIN`, `TREASURER` |
| POST / GET | `/api/fee-sheets/preview`, `/api/fee-sheets`, `/api/fee-sheets/:period` | Xem trước / lập / đọc bảng phí tháng (ẩn `headName` với `TREASURER`) | `ADMIN`, `TREASURER` |
| GET / POST | `/api/charges`, `/api/charges/:id/receipt` | Tra cứu dòng phí / xác nhận thu tiền mặt + Audit Log | `ADMIN`, `TREASURER` |
