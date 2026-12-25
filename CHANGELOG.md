# Changelog

Mọi thay đổi quan trọng của dự án **BlueMoon (Nhóm 09 — IT3180)** được ghi nhận tại tệp này theo chuẩn [Keep a Changelog](https://keepachangelog.com/vi/1.1.0/) và đánh số phiên bản theo [Semantic Versioning](https://semver.org/).

## [1.0.0] - 2026-12-25

### Added
- **Chuẩn hóa Repository (`docs/repo-setup`):** Bổ sung `README.md` tổng thể, `CHANGELOG.md`, `.gitignore` gốc, `.mailmap` và mẫu Pull Request (`.github/pull_request_template.md`).
- **Sprint 3 — Biến động cư trú, Báo cáo công nợ & Phân quyền RBAC (PR #1, #4, #5, #6, #8):**
  - Backend: API tạm trú/tạm vắng (`/api/residency-records`, hỗ trợ `requestId` idempotent, chặn chồng lấn & người đã chuyển đi), API báo cáo thu phí & công nợ (`/api/reports/fees`, `/api/reports/debts`), phân quyền 3 vai trò (`ADMIN`, `MANAGER`, `TREASURER`), ẩn tên chủ hộ ở dữ liệu tài chính đối với Thủ quỹ.
  - Frontend: Màn hình `/tam-tru-tam-vang` (kèm xuất danh sách TXT UTF-8), `/bao-cao`, route guard `RequireAccess`, trang `/tai-khoan` và `403`, tích hợp API thật Sprint 3.
- **Quản lý Tài khoản, An toàn CSDL & Kiểm thử (PR #2, #7, #8):**
  - Quản lý tài khoản nội bộ (`/api/accounts`), khóa tài khoản 10 phút sau 5 lần nhập sai mật khẩu (`423`), hủy session cũ khi đổi mật khẩu/vô hiệu hóa, Audit Log đồng bộ trong SQL transaction.
  - Dữ liệu mẫu giả lập sạch (`seed.sql`), script sinh 500 hộ đo hiệu năng (`seed500.js`), script sao lưu/khôi phục MySQL (`backend/scripts/`).
  - Bộ 9 tệp unit test Backend (`backend/tests/`), 3 tệp unit/adapter test Frontend (`frontend/tests/`) và kịch bản Playwright E2E.

### Changed
- Hợp nhất toàn bộ mã nguồn Backend & Frontend về kho lưu trữ công khai duy nhất `vuzvuz/Nhom9-172881-IT3180`, áp dụng quy trình Pull Request có rà soát chéo.
- Đồng bộ tên cơ sở dữ liệu chuẩn `bluemoon` (`utf8mb4`) và chuyển mặc định Frontend sang kết nối Backend thật qua proxy `/api`.

## [0.2.0] - 2026-12-09 (Sprint 2)

### Added
- Backend & Frontend Sprint 2: Danh mục khoản thu bắt buộc/tự nguyện (`US-04`), tự động xem trước và lập bảng thu phí hằng tháng theo diện tích m² (`US-05`), xác nhận thu tiền mặt kèm Audit Log (`US-06`).
- Tích hợp giao diện Sprint 1–2 với Backend API thật.

## [0.1.0] - 2026-11-23 (Sprint 1)

### Added
- Backend & Frontend Sprint 1: Khởi tạo cơ sở dữ liệu MySQL, đăng nhập & đổi mật khẩu (`US-08`), quản lý hộ gia đình (`US-01`) và nhân khẩu (`US-02`).
