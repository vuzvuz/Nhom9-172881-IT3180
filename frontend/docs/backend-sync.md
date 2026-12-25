# Kiểm tra đồng bộ Frontend và Backend

Khởi động Express và MySQL theo [hướng dẫn Backend](../../backend/README.md). Từ thư mục `frontend`, chạy `npm.cmd ci`, đặt `$env:VITE_USE_MOCK = 'false'` rồi chạy `npm.cmd run dev`. Proxy mặc định trỏ tới `http://localhost:5000`. Đặt `VITE_API_URL` nếu Backend chạy ở địa chỉ khác. Để chạy demo, đặt `VITE_USE_MOCK=true` trước khi khởi động Vite.

## Bảy nhóm chức năng

| Nhóm | Trạng thái | Cách kiểm tra |
| --- | --- | --- |
| Tài khoản | Hoàn thành trên Backend | Đăng nhập Admin, vào **Quản lý tài khoản**, tìm tên hoặc lọc vai trò và trạng thái. Tạo tài khoản, thử tên trùng, đặt lại mật khẩu, vô hiệu hóa và kích hoạt. Hai vai trò còn lại nhận 403 khi truy cập trực tiếp. |
| Hộ gia đình | Hoàn thành | Đăng nhập Admin hoặc Ban quản trị, sửa diện tích hoặc chủ hộ. Vô hiệu hóa có xác nhận, chọn **Đã vô hiệu hóa** để tìm lại và kích hoạt. |
| Nhân khẩu | Hoàn thành | Lọc theo căn hộ, tìm theo tên hoặc CCCD, đánh dấu chuyển đi. Chọn **Đã chuyển đi**, cho cư trú trở lại và đối chiếu trạng thái với hồ sơ tạm trú hoặc tạm vắng gần nhất. |
| Báo cáo | Hoàn thành | Đăng nhập Admin hoặc Thủ quỹ, chọn tháng hoặc khoảng kỳ. Mục **Còn nợ** dùng báo cáo công nợ. Các trạng thái khác dùng báo cáo thu phí. Mở chi tiết một dòng rồi chuyển đến thu phí đúng căn hộ, đúng kỳ. |
| Bộ lọc phía Backend | Hoàn thành theo hợp đồng hiện tại | Xem Network khi lọc hộ, nhân khẩu, danh mục phí, thu phí, báo cáo hoặc cư trú. Gõ nhanh trong ô tìm kiếm để kiểm tra debounce. |
| Thu phí | Hoàn thành | Chọn kỳ, căn hộ và trạng thái. Đối chiếu phải nộp, đã thu và còn nợ. Xác nhận tiền mặt trên một dòng chưa nộp, sau đó kiểm tra biên nhận và trạng thái mới. |
| Chi tiết cư trú | Hoàn thành | Vào **Tạm trú/Tạm vắng**, lọc theo loại, thời hạn hoặc khoảng ngày. Mở một hồ sơ và kiểm tra Network có yêu cầu lấy chi tiết theo ID. |

## API sử dụng

| Nhóm | Phương thức, đường dẫn và tham số |
| --- | --- |
| Tài khoản | `GET /api/accounts` với `q`, `role`, `status`. `POST /api/accounts`, `PATCH /api/accounts/:id/status`, `PATCH /api/accounts/:id/password`. |
| Hộ gia đình | `GET /api/households` với `q`, `includeInactive`. `PUT /api/households/:id`, `PATCH /api/households/:id/status`. |
| Nhân khẩu | `GET /api/residents` với `householdId`, `includeMovedOut`. `PATCH /api/residents/:id/move-out`, `PATCH /api/residents/:id/residing`. |
| Báo cáo | `GET /api/reports/fees` và `GET /api/reports/debts` với `mode`, `period` hoặc `from` và `to`, cùng `feeId`, `q`. Báo cáo phí nhận thêm `status`. |
| Danh mục và bảng phí | `GET /api/fees` với `q`, `type`. `GET /api/fee-sheets/:period` đọc một kỳ. |
| Thu phí | `GET /api/charges` với `period`, `q`, `status`. `POST /api/charges/:id/receipt` ghi nhận tiền mặt theo ID charge. Mỗi biên nhận thanh toán toàn bộ một charge. |
| Cư trú | `GET /api/residency-records` với `q`, `type`, `term`, `from`, `to`. `GET /api/residency-records/:id` khi mở chi tiết. |

Backend hỗ trợ tải kèm hộ đã vô hiệu hóa và nhân khẩu đã chuyển đi. Chế độ chỉ xem các hồ sơ này lọc trên kết quả trả về. Tìm tên, CCCD hoặc số căn hộ trên trang Nhân khẩu cũng lọc trên kết quả trả về vì endpoint danh sách nhân khẩu chưa có tham số từ khóa.

Báo cáo dùng tổng tiền và số căn hộ duy nhất do Backend trả về. Mỗi dòng chi tiết ứng với một căn hộ trong một kỳ. Từ khóa và trạng thái thanh toán lọc dòng chi tiết. Kỳ thu và khoản thu xác định phạm vi tính tổng.

## Chạy kiểm thử

| Lệnh từ `frontend` | Phạm vi |
| --- | --- |
| `npm.cmd test` | Logic nghiệp vụ và hợp đồng HTTP với Fetch mock. |
| `npm.cmd run test:e2e` | Playwright trên Chrome với dữ liệu demo. |
| `npm.cmd run test:e2e:backend` | Playwright trên Chrome ở chế độ Backend với phản hồi HTTP mock. |
| `npm.cmd run build` | Build production bằng Vite. |

Để kiểm thử với API thật, dùng cơ sở dữ liệu kiểm thử mới và nạp `backend/database/schema.sql` rồi `backend/database/seed.sql` với bộ ký tự UTF-8. Bộ test tạo tài khoản, đăng ký cư trú, lập bảng phí và ghi biên nhận trong cơ sở dữ liệu đó. Nạp dữ liệu mẫu sạch trước mỗi lần chạy.

Khởi động Backend với cơ sở dữ liệu kiểm thử. Đặt `BLUEMOON_ADMIN_PASSWORD`, `BLUEMOON_MANAGER_PASSWORD` và `BLUEMOON_TREASURER_PASSWORD` theo các tài khoản mẫu của Backend. Chạy từ thư mục `frontend` như sau.

```powershell
$env:BLUEMOON_LIVE_API = '1'
$env:VITE_API_URL = 'http://localhost:5000'
npm.cmd run test:e2e:backend
Remove-Item Env:BLUEMOON_LIVE_API
```

## Các tệp thay đổi trong frontend

| Phạm vi | Tệp |
| --- | --- |
| Tài khoản và phân quyền | `src/App.jsx`, `src/components/AppLayout.jsx`, `src/pages/Accounts.jsx`, `src/services/accountApi.js`, `src/services/permissions.js` |
| Hộ, nhân khẩu và cư trú | `src/components/HouseholdTable.jsx`, `src/pages/Households.jsx`, `src/pages/Residents.jsx`, `src/pages/Residency.jsx`, `src/services/mockApi.js`, `src/services/residencyApi.js`, `src/services/residencyLogic.js`, `src/services/validation.js` |
| Thu phí và báo cáo | `src/pages/FeeCatalog.jsx`, `src/pages/MonthlyFees.jsx`, `src/pages/Collections.jsx`, `src/pages/Reports.jsx`, `src/services/feeApi.js`, `src/services/reportApi.js` |
| Tài nguyên dùng chung | `src/components/Feedback.jsx`, `src/components/Management.jsx`, `src/hooks/useDebouncedValue.js`, `src/hooks/useResources.js`, `src/services/backendApi.js`, `src/services/http.js`, `src/services/index.js` |
| Kiểm thử | `e2e/backend.spec.js`, `e2e/backend.live.spec.js`, `playwright.backend.config.js`, `tests/backendIntegration.test.js`, `tests/sprint3.test.js` |
| Hướng dẫn | `README.md`, `docs/backend-sync.md` |
