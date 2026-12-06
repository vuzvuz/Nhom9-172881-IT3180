# BlueMoon Frontend · Sprint 1–3

Cổng quản trị chung cư BlueMoon viết bằng React, Vite, React Router, Lucide React và CSS thuần.

## Chạy trên PowerShell

Yêu cầu Node.js 20.19+ trong nhánh 20 hoặc Node.js 22.12 trở lên. Từ thư mục gốc repository, chạy:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Mở địa chỉ Vite in ra, thường là `http://localhost:5173`. Dùng `npm.cmd run build` để tạo bản production và `npm.cmd run preview` để xem bản build. Khi phục vụ bản build trên hosting tĩnh, cấu hình chuyển các đường dẫn ứng dụng về `index.html` để tải lại trang con được.

## Kết nối backend

Mặc định frontend gọi **backend thật** qua đường dẫn `/api`. Khi chạy `npm run dev`, Vite chuyển tiếp `/api` sang `http://localhost:5000`, nên trình duyệt coi như cùng địa chỉ và cookie đăng nhập hoạt động bình thường.

1. Chạy backend theo `backend/README.md` (MySQL, `.env`, tạo tài khoản, `npm run dev`). Khi nạp `schema.sql`, thêm `--default-character-set=utf8mb4` để các giá trị tiếng Việt như `'Tiền mặt'` không bị lưu sai.
2. Chạy frontend như hướng dẫn ở trên rồi đăng nhập bằng tài khoản vừa tạo.

Tùy chọn trong `frontend/.env` (xem `.env.example`):

| Biến | Ý nghĩa |
| --- | --- |
| `VITE_API_URL` | Địa chỉ backend mà Vite chuyển tiếp tới, mặc định `http://localhost:5000` |
| `VITE_USE_MOCK` | Đặt `true` để chạy bằng dữ liệu giả như trước, không cần backend |

Các trang không gọi API trực tiếp mà đi qua `src/services/index.js`. File này chọn `backendApi.js` (API thật, dùng `http.js`) hoặc các service mô phỏng (`mockApi.js`, `feeApi.js`). Khi phiên hết hạn (401), ứng dụng tự đưa người dùng về trang đăng nhập.

## Dùng thử (chế độ dữ liệu giả)

- Tài khoản demo là `admin`, mật khẩu ban đầu là `BlueMoon123!`.
- Đăng nhập để xem tổng quan, tìm kiếm và thêm hộ gia đình, lọc và chỉnh sửa danh sách nhân khẩu, hoặc đổi mật khẩu.
- Hộ gia đình và nhân khẩu tạo trong quá trình demo được lưu trong `localStorage` của trình duyệt. Các hồ sơ mặc định là dữ liệu giả.
- Phiên đăng nhập dùng `sessionStorage`. Mật khẩu mới chỉ nằm trong bộ nhớ JavaScript của trang, có hiệu lực khi đăng xuất rồi đăng nhập lại trong cùng lượt chạy, và trở về giá trị mặc định khi tải lại trang.
- Để khôi phục dữ liệu mẫu, xóa khóa `bluemoon-sprint1-data-v1` trong Local Storage của địa chỉ đang demo và tải lại trang.

## Cấu trúc

| Đường dẫn | Nội dung |
| --- | --- |
| `src/pages/` | Các trang Sprint 1, thu phí Sprint 2 và cư trú/báo cáo Sprint 3 |
| `src/components/` | Bố cục, bảng, trường nhập, modal và phản hồi |
| `src/hooks/` | Trạng thái tải dữ liệu và xử lý biểu mẫu |
| `src/data/` | Dữ liệu mẫu |
| `src/services/` | Gọi API backend (`backendApi.js`, `http.js`), API mô phỏng và quy tắc kiểm tra đầu vào |
| `src/styles/` | CSS cơ sở và bố cục responsive |
| `src/utils/` | Định dạng và chuẩn hóa tìm kiếm |

Xem [mô hình dữ liệu và hợp đồng API đề xuất](docs/data-contract.md) để tích hợp backend.

## Sprint 3

- `/tam-tru-tam-vang`: đăng ký tạm trú/tạm vắng, lọc, xem chi tiết và xuất danh sách TXT UTF-8.
- `/bao-cao`: tổng phải thu/đã thu/còn nợ từ bảng phí Sprint 2; xem theo tháng, khoảng kỳ, khoản thu và trạng thái thanh toán.
- Nhân khẩu hiển thị trạng thái cư trú; báo cáo có thể chuyển đến thu phí đúng kỳ/căn hộ.
- Dữ liệu cũ tiếp tục dùng; không cần xóa hoặc reset localStorage/IndexedDB. Dùng cùng URL origin (localhost và 127.0.0.1 có storage riêng).
- Chạy `npm.cmd test` để kiểm tra logic và mock API; `npm.cmd run build` để build.

Xem [tài liệu Sprint 2](../docs/frontend-sprint2.md) và [Sprint 3: hướng dẫn demo, kiểm thử, ERD, SQL, API, giả định và giới hạn](../docs/frontend-sprint3.md). Trạng thái cư trú demo đổi ngay khi xác nhận và không tự hoàn nguyên sau hết hạn; thời hạn được hiển thị riêng. Chưa có backend thật hoặc UAT hoàn chỉnh.
