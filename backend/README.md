
# BlueMoon Backend

Backend Node.js + Express + MySQL cho hệ thống quản lý chung cư BlueMoon. Hệ thống hỗ trợ quản lý hộ gia đình, nhân khẩu, tài khoản nội bộ, xác thực đăng nhập và các nghiệp vụ quản lý chung cư.

## 1. Yêu cầu môi trường

- Node.js 20.19+ trở lên.
- MySQL 8.0.16+ (mặc định `localhost:3306`).
- Git Bash hoặc terminal tương đương.

## 2. Cấu trúc thư mục

```text
backend/
├── database/
│   ├── schema.sql
│   └── createAccount.js
├── src/
│   ├── config/
│   │   └── database.js
│   ├── controllers/
│   ├── services/
│   ├── routes/
│   ├── middlewares/
│   ├── utils/
│   │   ├── AppError.js
│   │   └── asyncHandler.js
│   ├── app.js
│   └── server.js
├── tests/
│   ├── accountService.test.js
│   ├── authService.test.js
│   ├── householdService.test.js
│   ├── residentService.test.js
│   ├── feeValidation.test.js
│   ├── sprint2Services.test.js
│   ├── sprint3Rbac.test.js
│   ├── sprint3Services.test.js
│   └── sprint3Validation.test.js
├── .env
└── package.json
```

## 3. Cài đặt

Mở terminal tại thư mục dự án:

```bash
cd backend
npm install
```

## 4. Cấu hình database

Mở MySQL Workbench, chạy file:

```text
database/schema.sql
```

Hoặc sử dụng dòng lệnh:

```bash
mysql -u root -p --default-character-set=utf8mb4 < database/schema.sql
```

Kiểm tra database:

```sql
USE bluemoon;
SHOW TABLES;
```

Database sử dụng MySQL với charset `utf8mb4`.

## 5. Cấu hình biến môi trường

Tạo file `.env` trong thư mục `backend`:

```env
PORT=5000

DB_HOST=localhost
DB_USER=root
DB_PASSWORD=mat_khau_mysql_cua_ban
DB_NAME=bluemoon

SESSION_SECRET=mot_chuoi_ngau_nhien_dai
```

Lưu ý:

- Mỗi máy sử dụng mật khẩu MySQL riêng.
- Nếu mật khẩu có ký tự đặc biệt như `#`, `$` hoặc `\`, nên đặt trong dấu nháy.
- Không commit file `.env` lên Git.
- Không chia sẻ `SESSION_SECRET` hoặc thông tin kết nối database.

## 6. Tạo tài khoản quản trị ban đầu

Sử dụng script tạo tài khoản:

```bash
node database/createAccount.js admin "BlueMoon123!" "Quản trị viên" admin
node database/createAccount.js manager "Manager123!" "Ban quản trị" manager
node database/createAccount.js treasurer "Treasurer123!" "Thủ quỹ" treasurer
```

Mật khẩu được băm bằng bcrypt trước khi lưu vào database.

Lưu ý:

- Đây là tài khoản khởi tạo ban đầu.
- Thay mật khẩu mẫu bằng mật khẩu riêng khi triển khai.
- Không tạo tài khoản bằng cách lưu mật khẩu dạng văn bản trực tiếp vào database.
- Không commit thông tin tài khoản và mật khẩu thực tế.

## 7. Tài khoản và xác thực

Hệ thống hỗ trợ các vai trò tài khoản:

| Role | Ý nghĩa |
|---|---|
| `admin` | Quản trị viên |
| `manager` | Người quản lý |
| `treasurer` | Thủ quỹ |

Các chức năng quản lý tài khoản:

- Xem danh sách tài khoản.
- Tìm kiếm tài khoản theo tên đăng nhập hoặc họ tên.
- Lọc theo vai trò và trạng thái.
- Tạo tài khoản mới.
- Kích hoạt hoặc vô hiệu hóa tài khoản.
- Đặt lại mật khẩu tài khoản.

### Quy tắc bảo mật đăng nhập

- Mật khẩu được băm bằng bcrypt.
- Sử dụng session để duy trì trạng thái đăng nhập.
- Người chưa đăng nhập không được truy cập các API yêu cầu xác thực.
- Tài khoản bị vô hiệu hóa không thể đăng nhập.
- Khóa tài khoản khi đạt 5 lần nhập sai mật khẩu liên tiếp.
- Thời gian khóa tài khoản là 10 phút.
- Khi đăng nhập thành công hoặc hết thời gian khóa, bộ đếm số lần đăng nhập sai được đặt lại.
- Khi đặt lại mật khẩu, trạng thái khóa và bộ đếm đăng nhập sai cũng được đặt lại.

## 8. Danh sách API

Các API được tổ chức theo nhóm chức năng.

### Health check

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/health` | Kiểm tra trạng thái backend |

### Authentication

Base URL: `/api/auth`

| Method | Endpoint | Mô tả | Xác thực |
|---|---|---|---|
| POST | `/api/auth/login` | Đăng nhập | Không |
| GET | `/api/auth/session` | Lấy thông tin phiên đăng nhập hiện tại | Không |
| POST | `/api/auth/logout` | Đăng xuất | Có |
| POST | `/api/auth/change-password` | Đổi mật khẩu | Có |

### Account Management

Base URL: `/api/accounts`

**Tất cả endpoint trong nhóm này đều yêu cầu đăng nhập bằng tài khoản có role `admin`.**

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/accounts` | Lấy danh sách tài khoản |
| POST | `/api/accounts` | Tạo tài khoản |
| PATCH | `/api/accounts/:id/status` | Kích hoạt hoặc vô hiệu hóa tài khoản |
| PATCH | `/api/accounts/:id/password` | Đặt lại mật khẩu tài khoản |

**Lưu ý:**

- `PATCH /api/accounts/:id/password` là endpoint đặt lại mật khẩu do admin thực hiện.
- `POST /api/auth/change-password` là endpoint để người dùng đã đăng nhập tự đổi mật khẩu.
- Hai chức năng này khác nhau và không được nhầm lẫn.

### Request Body

#### 1. Đổi mật khẩu cá nhân

**Endpoint:** `POST /api/auth/change-password`

**Request body:**

```json
{
  "currentPassword": "OldPassword123",
  "newPassword": "NewPassword123",
  "confirmPassword": "NewPassword123"
}
```

- Yêu cầu người dùng đã đăng nhập.
- Mật khẩu mới phải có ít nhất 8 ký tự.
- Mật khẩu mới phải khác mật khẩu hiện tại.
- Mật khẩu xác nhận phải trùng mật khẩu mới.
- Thành công trả về `204 No Content`.

#### 2. Admin đặt lại mật khẩu

**Endpoint:** `PATCH /api/accounts/:id/password`

**Request body:**

```json
{
  "newPassword": "NewPassword123",
  "confirmPassword": "NewPassword123"
}
```

- Chỉ tài khoản có role `admin` được thực hiện.
- Mật khẩu mới phải có ít nhất 8 ký tự.
- Mật khẩu xác nhận phải trùng mật khẩu mới.
- Sau khi đặt lại mật khẩu, hệ thống reset số lần đăng nhập sai và trạng thái khóa tài khoản.
- Thành công trả về `204 No Content`.

### Households

**Các endpoint trong nhóm này yêu cầu đăng nhập bằng tài khoản có role `admin` hoặc `manager`.**

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/households` | Danh sách hộ đang hoạt động (`?q=&includeInactive=true`) |
| POST | `/api/households` | Thêm hộ gia đình |
| PATCH | `/api/households/:id/status` | Bật/tắt trạng thái hộ (`{ isActive }`) + Audit Log |

### Residents

**Các endpoint trong nhóm này yêu cầu đăng nhập bằng tài khoản có role `admin` hoặc `manager`.**

| Method | Endpoint | Mô tả |
|---|---|---|
| GET | `/api/residents` | Danh sách nhân khẩu (`?householdId=&includeMovedOut=false`), kèm `isResiding` và `residencyStatus` |
| POST | `/api/residents` | Thêm nhân khẩu |
| PUT | `/api/residents/:id` | Cập nhật nhân khẩu |
| PATCH | `/api/residents/:id/move-out` | Đánh dấu đã chuyển đi (`is_residing = 0`) + Audit Log |
| PATCH | `/api/residents/:id/residing` | Cập nhật trạng thái cư trú (`{ isResiding }`) + Audit Log |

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

Với `TREASURER`, tên chủ hộ (`headName`) được ẩn ở các endpoint tài chính và không tìm kiếm được theo `headName`.

Các API danh sách hỗ trợ tham số tìm kiếm hoặc lọc tương ứng.

## 9. Quy tắc dữ liệu

### Hộ gia đình

- Số căn hộ được loại bỏ khoảng trắng đầu/cuối và chuẩn hóa chữ hoa.
- Số căn hộ không được trùng.
- Diện tích phải lớn hơn 0.
- Diện tích tối đa hai chữ số thập phân.

### Nhân khẩu

- Ngày sinh phải đúng định dạng `YYYY-MM-DD`.
- Ngày sinh không được nằm trong tương lai.
- Người từ đủ 14 tuổi trở lên bắt buộc phải có CCCD.
- Người dưới 14 tuổi có thể không có CCCD.
- Nếu có CCCD, giá trị phải gồm đúng 12 chữ số.
- CCCD không được trùng với nhân khẩu khác.
- Quan hệ với chủ hộ thuộc một trong các giá trị:
  - `Chủ hộ`
  - `Vợ/chồng`
  - `Con`
  - `Cha/mẹ`
  - `Khác`

### Tài khoản

- Tên đăng nhập không được trùng.
- Mật khẩu khi tạo hoặc đặt lại phải có ít nhất 8 ký tự.
- Vai trò phải thuộc danh sách role hợp lệ.
- Không cho phép tài khoản tự vô hiệu hóa chính mình.

## 10. Định dạng phản hồi lỗi

Backend sử dụng định dạng lỗi thống nhất:

```json
{
  "message": "Dữ liệu không hợp lệ",
  "fields": {
    "username": "Tên đăng nhập là bắt buộc"
  }
}
```

| HTTP Status | Ý nghĩa |
|---|---|
| 200 | Thành công |
| 201 | Tạo dữ liệu thành công |
| 204 | Thành công, không có nội dung trả về |
| 400 | Tham số truy vấn/lọc không hợp lệ |
| 401 | Chưa đăng nhập hoặc thông tin đăng nhập không hợp lệ |
| 403 | Không có quyền thực hiện |
| 404 | Không tìm thấy dữ liệu |
| 409 | Dữ liệu bị trùng |
| 422 | Dữ liệu đầu vào không hợp lệ |
| 423 | Tài khoản đang bị khóa tạm thời |
| 500 | Lỗi máy chủ |

## 11. Chạy unit test

Sử dụng Node.js built-in test runner:

```bash
npm test
```

Các nhóm kiểm thử hiện tại:

- `accountService`: kiểm tra nghiệp vụ quản lý tài khoản.
- `authService`: kiểm tra đăng nhập, đổi mật khẩu và cơ chế khóa tài khoản.
- `householdService`: kiểm tra nghiệp vụ hộ gia đình.
- `residentService`: kiểm tra nghiệp vụ nhân khẩu.
- `feeValidation`, `sprint2Services`: khoản thu, bảng phí tháng và thu tiền.
- `sprint3*`: phân quyền, tạm trú/tạm vắng và báo cáo.

Test sử dụng `node:test` và `node:assert/strict`.

## 12. Chạy backend

Chạy server ở chế độ phát triển:

```bash
npm run dev
```

Kết quả mong đợi:

```text
MySQL connected successfully!
Server running at http://localhost:5000
```

Kiểm tra:

```text
http://localhost:5000/api/health
```

## 13. Kết nối Frontend

- Backend: `http://localhost:5000`
- Frontend: `http://localhost:5173`

CORS được cấu hình cho frontend.

Khi gọi API sử dụng session từ frontend, cần bật gửi cookie:

```javascript
fetch("http://localhost:5000/api/households", {
  method: "GET",
  credentials: "include"
});
```

Nếu không gửi cookie session, API yêu cầu đăng nhập có thể trả về `401 Unauthorized`.

## 14. Kiểm tra API bằng curl

Đăng nhập và lưu cookie:

```bash
curl -c cookies.txt -X POST http://localhost:5000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"username":"admin","password":"BlueMoon123!"}'
```

Gọi API yêu cầu đăng nhập:

```bash
curl -b cookies.txt http://localhost:5000/api/households
```

Đăng xuất:

```bash
curl -b cookies.txt -X POST http://localhost:5000/api/auth/logout
```

Lưu ý: Không commit `cookies.txt` hoặc các file JSON chứa dữ liệu kiểm thử.

## 15. Xử lý lỗi thường gặp

| Lỗi | Nguyên nhân và cách xử lý |
|---|---|
| `Access denied for user 'root'` | Kiểm tra tài khoản và mật khẩu MySQL trong `.env`. |
| `Unknown database` | Chưa chạy `database/schema.sql`. |
| `ECONNREFUSED` | MySQL chưa được khởi động hoặc sai cổng kết nối. |
| `pool.query is not a function` | Kiểm tra `src/config/database.js` và export pool. |
| `Missing script: "dev"` | Kiểm tra mục `scripts` trong `package.json`. |
| `Duplicate entry` | Dữ liệu có giá trị bị trùng, ví dụ tên đăng nhập hoặc số căn hộ. |
| API trả về `401` | Kiểm tra trạng thái đăng nhập và cookie session. |
| API trả về `403` | Tài khoản không có quyền thực hiện thao tác hoặc không đủ quyền truy cập. |
| API trả về `423` | Tài khoản đang bị khóa tạm thời do nhập sai mật khẩu nhiều lần. |

## 16. Lưu ý khi phát triển

- Không commit `.env`, `node_modules` và dữ liệu nhạy cảm.
- Không lưu mật khẩu dạng văn bản trực tiếp.
- Không ghi mật khẩu hoặc password hash vào log.
- Sử dụng unit test trước khi tích hợp hoặc thay đổi nghiệp vụ.
- Các thay đổi database cần được cập nhật đồng bộ với backend.
- Không tự ý chạy `npm audit fix --force` nếu chưa đánh giá ảnh hưởng đến phiên bản dependency.
