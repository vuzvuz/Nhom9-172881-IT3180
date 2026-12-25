# Phần Mềm Quản Lý và Thu Phí Chung Cư BlueMoon

> **Học phần:** IT3180 — Nhập môn Công nghệ phần mềm (Học kỳ 2026.1)  
> **Nhóm thực hiện:** Nhóm 09 — Lớp 172881  
> **Giảng viên hướng dẫn:** Nguyễn Mạnh Tuấn  
> **Phiên bản bàn giao:** `v1.0.0`

---

## 1. Giới thiệu & Phạm vi phiên bản `v1.0.0`

Ứng dụng web 3 tầng hỗ trợ Ban quản trị chung cư **BlueMoon** chuyển đổi từ quản lý thủ công (Excel, sổ giấy) sang phần mềm tập trung có xác thực, phân quyền RBAC và nhật ký kiểm toán (Audit Log).

### Chức năng hoàn thành (Sprint 1–3 — 8/8 User Stories Must/Should, 36/36 SP)
- **Quản lý hệ thống, Xác thực & Phân quyền (US-08 + RBAC):** Đăng nhập bằng session MySQL, mật khẩu băm BCrypt (tối thiểu 8 ký tự), khóa tài khoản 10 phút sau 5 lần nhập sai (`423`), đổi mật khẩu cá nhân, quản lý tài khoản nội bộ (Admin), phân quyền 3 vai trò (`ADMIN`, `MANAGER`, `TREASURER`) và ghi nhận Audit Log đồng bộ trong transaction.
- **Quản lý Hộ gia đình & Nhân khẩu (US-01, US-02):** Thêm/sửa/tìm kiếm/kích hoạt-vô hiệu hóa hộ gia đình; quản lý nhân khẩu, ràng buộc CCCD theo độ tuổi (`>= 14` tuổi bắt buộc 12 chữ số), trạng thái chuyển đi/cư trú.
- **Quản lý Danh mục Khoản thu & Thu phí (US-04, US-05, US-06):** Thiết lập khoản phí bắt buộc (theo diện tích m²) và đóng góp tự nguyện; xem trước & tự động lập bảng phí hằng tháng cho các hộ đang hoạt động; tra cứu và xác nhận thu tiền mặt kèm Audit Log, chặn thu trùng (`409`).
- **Biến động Cư trú & Báo cáo Thống kê (US-03, US-07):** Đăng ký tạm trú/tạm vắng (hỗ trợ `requestId` idempotent, chặn chồng lấn thời gian và người đã chuyển đi), xuất danh sách TXT UTF-8; báo cáo thu phí & công nợ theo tháng hoặc khoảng kỳ (ẩn tên chủ hộ ở tầng tài chính đối với `TREASURER`).

### Ngoài phạm vi `v1.0.0`
- **US-09 (`Could-have`):** Đã hỗ trợ xuất danh sách tạm trú/tạm vắng định dạng TXT UTF-8; xuất báo cáo tài chính Excel/PDF chuyển sang `v1.1.0`.
- **US-10 (Phí gửi xe), US-11 (Thu hộ điện/nước/internet):** Quy hoạch `v2.0.0`.

---

## 2. Kiến trúc & Công nghệ

| Tầng | Công nghệ | Cổng mặc định |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 7, React Router 7, Lucide React | `http://localhost:5173` |
| **Backend** | Node.js 20+, Express 5, `express-session`, `bcryptjs`, `mysql2` | `http://localhost:5000` |
| **Cơ sở dữ liệu** | MySQL 8.0.16+ (`utf8mb4`, database `bluemoon`) | `localhost:3306` |
| **Kiểm thử & CI** | Node built-in test runner (`node --test`), Playwright E2E, GitHub Actions | — |

### Cấu trúc thư mục

```text
Nhom9-172881-IT3180/
├── .github/
│   ├── workflows/ci.yml           # CI tự động chạy test BE/FE và build FE
│   └── pull_request_template.md   # Mẫu Pull Request kèm checklist & khai báo AI
├── backend/                       # REST API (31 endpoints), phân lớp MVC/Service
│   ├── database/                  # schema.sql, seed.sql, seed500.js, createAccount.js
│   ├── scripts/                   # Script backup/restore MySQL
│   ├── src/                       # config, controllers, middlewares, routes, services, utils
│   └── tests/                     # 9 bộ unit test (Sprint 1-3 & RBAC)
├── frontend/                      # Giao diện React + Vite (mặc định nối API thật)
│   ├── src/                       # components, data, hooks, pages, services, styles, utils
│   ├── tests/                     # 3 bộ unit/adapter test (36 test cases)
│   └── e2e/                       # Kịch bản Playwright E2E
├── docs/                          # Tài liệu kỹ thuật Sprint 2, Sprint 3
├── CHANGELOG.md                   # Nhật ký thay đổi theo phiên bản
├── .mailmap                       # Chuẩn hóa định danh thành viên trong Git
└── README.md
```

---

## 3. Hướng dẫn Cài đặt & Chạy Nhanh

### Yêu cầu môi trường
- **Node.js** `20.19+` (hoặc `22.12+`)
- **MySQL** `8.0.16+`

### Bước 1 — Khởi tạo Cơ sở dữ liệu
```bash
mysql -u root -p --default-character-set=utf8mb4 < backend/database/schema.sql
# (Tùy chọn) Nạp dữ liệu mẫu giả lập sạch:
mysql -u root -p --default-character-set=utf8mb4 bluemoon < backend/database/seed.sql
```

### Bước 2 — Cấu hình & Chạy Backend
```bash
cd backend
npm ci
```
Tạo file `backend/.env` từ `backend/.env.example` (không commit file `.env`):
```env
PORT=5000
DB_HOST=localhost
DB_USER=root
DB_PASSWORD=mat_khau_mysql_cua_ban
DB_NAME=bluemoon
SESSION_SECRET=mot_chuoi_ngau_nhien_du_dai
```
Khởi tạo 3 tài khoản dùng thử theo 3 vai trò RBAC và khởi chạy server:
```bash
node database/createAccount.js admin "BlueMoon123!" "Quản trị viên" admin
node database/createAccount.js manager "Manager123!" "Ban quản trị" manager
node database/createAccount.js treasurer "Treasurer123!" "Thủ quỹ" treasurer
npm run dev
```
Kiểm tra nhanh tại `http://localhost:5000/api/health`. Xem chi tiết 31 API endpoints tại [backend/README.md](backend/README.md).

### Bước 3 — Chạy Frontend
Mở terminal mới tại thư mục gốc:
```bash
cd frontend
npm ci
npm run dev
```
Truy cập `http://localhost:5173`. Vite tự động chuyển tiếp `/api` sang `http://localhost:5000` kèm cookie phiên. Xem thêm chế độ demo offline (`VITE_USE_MOCK=true`) và ma trận RBAC tại [frontend/README.md](frontend/README.md).

### Tài khoản dùng thử (dữ liệu giả lập)
| Vai trò | Tên đăng nhập | Mật khẩu khởi tạo | Phạm vi quyền |
| :--- | :--- | :--- | :--- |
| `ADMIN` | `admin` | `BlueMoon123!` | Toàn quyền quản trị, tài khoản, dân cư và tài chính |
| `MANAGER` | `manager` | `Manager123!` | Quản lý hộ gia đình, nhân khẩu, tạm trú/tạm vắng |
| `TREASURER` | `treasurer` | `Treasurer123!` | Quản lý khoản thu, bảng phí tháng, thu tiền, báo cáo công nợ |

---

## 4. Kiểm thử tự động

```bash
# Backend unit tests (9 bộ test Sprint 1-3 & RBAC)
cd backend && npm test

# Frontend unit/adapter tests & production build
cd frontend && npm test && npm run build

# (Tùy chọn) Frontend Playwright E2E
cd frontend && npm run test:e2e
```

---

## 5. Nhóm thực hiện (Nhóm 09 — IT3180)

| STT | Họ và tên | MSSV | Lớp | GitHub | Vai trò chính |
| :---: | :--- | :--- | :--- | :--- | :--- |
| 1 | Lại Lâm Vũ | 202416406 | Khoa học máy tính 07 - K69 | `@vuzvuz` | PM / Scrum Master / Product Owner |
| 2 | Nguyễn Duy Hoàn | 202416206 | Khoa học máy tính 03 - K69 | `@hoan189` | Backend Dev (Sprint 1, Auth/RBAC, Database, Backup) |
| 3 | Đặng Hoàng Dũng | 202400039 | Khoa học máy tính 06 - K69 | `@alwaytiredz` | Backend Dev (Sprint 2–3, Kiến trúc, Nghiệp vụ thu phí) |
| 4 | Hoàng Nguyên Khang | 202416236 | Khoa học máy tính 05 - K69 | `@fwkhangliu` | Frontend Dev (UI/UX Sprint 1–3, RBAC UI, Demo) |
| 5 | Nguyễn Trung Hiếu | 202416199 | Khoa học máy tính 03 - K69 | `@NguyenTrungHieu60022062` | Fullstack Dev (Tích hợp Sprint 3, Kiểm thử QA, Đóng gói) |

---

## 6. Liên kết tài liệu & Demo

- **Tài liệu Backend & API:** [backend/README.md](backend/README.md)
- **Tài liệu Frontend & RBAC:** [frontend/README.md](frontend/README.md)
- **Tài liệu Sprint 2 & Sprint 3:** [docs/frontend-sprint2.md](docs/frontend-sprint2.md), [docs/frontend-sprint3.md](docs/frontend-sprint3.md)
- **Nhật ký phiên bản:** [CHANGELOG.md](CHANGELOG.md)
- **Video Demo:** *(Cập nhật link trước buổi bảo vệ 26/12/2026)*
