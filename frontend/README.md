# BlueMoon Frontend · Sprint 1–3

Cổng quản trị chung cư BlueMoon viết bằng React, Vite, React Router, Lucide React và CSS thuần.

## Chạy trên PowerShell

Yêu cầu Node.js 20.19+ trong nhánh 20 hoặc Node.js 22.12 trở lên. Từ thư mục gốc repository, chạy:

```powershell
Set-Location frontend
npm.cmd ci
npm.cmd run dev
```

Mở địa chỉ Vite in ra, thường là `http://localhost:5173`. Dùng `npm.cmd run build` để tạo bản production và `npm.cmd run preview` để xem bản build. Mặc định sử dụng xác thực backend thật; muốn demo offline cần đặt `VITE_USE_MOCK=true`. Khi phục vụ bản build trên hosting tĩnh, cấu hình chuyển các đường dẫn ứng dụng về `index.html` để tải lại trang con được.

## Tích hợp vào repository nhóm

Nhánh này kế thừa `main` tại `0f14ec0` của `vuzvuz/Nhom9-172881-IT3180`, giữ nguyên lớp API thật và proxy đã có, rồi cherry-pick Sprint 3 và RBAC (giữ AuthorDate). Chỉ frontend và tài liệu Sprint 3 thay đổi; không sửa thư mục hoặc nhánh backend.

- Chế độ thật: giữ `/auth/session`, `/auth/login`, `/auth/logout`, `/auth/change-password` cùng các endpoint hộ, nhân khẩu và thu phí đang có. Frontend nhận `role` từ phản hồi auth, không tự gán ADMIN cho tài khoản legacy thiếu role. Backend cần bổ sung role/quyền nếu chưa hỗ trợ.
- US-07 đọc bảng phí thật qua adapter hiện có; Thủ quỹ không gọi API hồ sơ dân cư. Thông tin căn hộ trên dashboard tài chính lấy từ snapshot kỳ gần nhất.
- US-03 gọi `/residency-records` của backend ở chế độ thật (`residencyApi` trong `backendApi.js`); chế độ demo vẫn dùng mock. Trang Bảng phí, Thu phí và Báo cáo mặc định mở tháng hiện tại, riêng chế độ demo mở kỳ `2026-10`.
- Hướng dẫn RBAC và kết quả 33 test/12 test bên dưới là phần bàn giao mock gốc. Sau tích hợp: **36 unit test, 12 E2E demo và 2 E2E adapter backend**. Kiểm thử adapter dùng phản hồi HTTP mô phỏng, chưa phải kiểm thử với máy chủ/MySQL thật.

Chạy demo offline trên PowerShell:

```powershell
$env:VITE_USE_MOCK = 'true'
npm.cmd run dev
```

Kiểm thử: `npm.cmd test`, `npm.cmd run test:e2e`, `npm.cmd run test:e2e:backend`, `npm.cmd run build`. Không cần bật biến demo cho các lệnh kiểm thử vì cấu hình Playwright thiết lập chế độ riêng. Bản build demo cần cả `VITE_USE_MOCK=true` và `VITE_ENABLE_DEMO_AUTH=true`; bản build thông thường giữ backend thật.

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

- Ba tài khoản demo: `admin` / `BlueMoon123!`, `manager` / `Manager123!`, `treasurer` / `Treasurer123!`. Vai trò được xác định từ tài khoản; không có lựa chọn role trên form.
- Admin sử dụng toàn bộ chức năng; Ban quản trị dùng các chức năng dân cư; Thủ quỹ dùng các chức năng thu phí/công nợ.
- Hộ gia đình và nhân khẩu tạo trong quá trình demo được lưu trong `localStorage` của trình duyệt. Các hồ sơ mặc định là dữ liệu giả.
- Phiên demo dùng `sessionStorage` (`bluemoon-demo-session-v2`), chỉ chứa username và mã phiên; không lưu password/role. Mật khẩu mới của từng tài khoản chỉ nằm trong bộ nhớ JavaScript của trang, có hiệu lực khi đăng xuất rồi đăng nhập lại trong cùng lượt chạy, và trở về giá trị mặc định khi tải lại trang. Mật khẩu không lưu vào localStorage hoặc sessionStorage.
- Phiên cũ `bluemoon-sprint1-session` yêu cầu đăng nhập lại một lần; dữ liệu hộ/nhân khẩu/cư trú/thu phí không đổi và không bị xóa.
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

## Hoàn thiện Sprint 3 · RBAC

Đợt cải tiến này chỉ thay đổi frontend, không chỉnh backend, database hoặc API contract. Các mô tả một tài khoản admin trong tài liệu sprint trước là trạng thái lịch sử; phần dưới mô tả mock authentication và phân quyền hiện tại.

### Ma trận quyền

| Chức năng / Route | ADMIN | MANAGER | TREASURER |
| --- | --- | --- | --- |
| Tổng quan `/` | Dân cư và tài chính | Dân cư, thống kê cư trú | Thu phí, căn hộ tối thiểu |
| Hộ gia đình `/ho-gia-dinh` | Có | Có | 403 |
| Nhân khẩu `/nhan-khau` | Có | Có | 403 |
| US-03 `/tam-tru-tam-vang` | Có, gồm xuất TXT | Có, gồm xuất TXT | 403 |
| Khoản thu `/khoan-thu` | Có | 403 | Có |
| Bảng tháng `/bang-phi` | Có | 403 | Có |
| Thanh toán `/thu-phi` | Có | 403 | Có |
| US-07 `/bao-cao` | Có | 403 | Có |
| Tài khoản `/tai-khoan` | Có | Có | Có |
| Đổi mật khẩu `/doi-mat-khau`, đăng xuất | Có | Có | Có |

Admin thấy toàn bộ dữ liệu hiện có. Ban quản trị không mount phần dashboard tài chính và không mở IndexedDB thu phí. Thủ quỹ không tải danh sách hộ/nhân khẩu/cư trú qua các service quản lý dân cư; dashboard chỉ lấy id căn hộ, số căn hộ và diện tích. Bảng tháng, tra cứu thanh toán, modal và báo cáo của Thủ quỹ không hiển thị/tìm theo tên chủ hộ. Receipt vẫn có người thu và ngày thu để đối chiếu nghiệp vụ. Snapshot lịch sử vẫn giữ nguyên tên chủ hộ cho Admin; việc ẩn chỉ xảy ra ở dữ liệu trả về màn hình, không xóa dữ liệu đã lưu.

### Luồng xác thực và kiểm tra quyền

1. `authApi.js` tách adapter mock development/demo khỏi service dữ liệu. `index.js` giữ mặc định adapter backend thật từ repository đích. Mock chỉ được chọn khi `VITE_USE_MOCK=true`; adapter mock chỉ hoạt động khi Vite DEV hoặc `VITE_ENABLE_DEMO_AUTH=true` cho bản demo.
2. Form chỉ nhập username/password. Role lấy từ hồ sơ account của adapter. Session không chứa role; giá trị role nhét thêm vào storage hoặc form bị bỏ qua, username không nhận diện được không tạo phiên. Role không hợp lệ/mất role không được mặc định ADMIN.
3. Login thành công phục hồi route nội bộ đã yêu cầu nếu account có quyền. Nếu không, Admin/Ban quản trị về `/`, Thủ quỹ về `/bao-cao`. Không nhận redirect bên ngoài hoặc route chưa đăng ký.
4. `permissions.js` là nơi duy nhất định nghĩa role → permission và route → permission. Sidebar desktop/mobile lọc qua cùng chính sách; nhóm menu rỗng bị ẩn. Dashboard dùng các khối dân cư/tài chính chung thay vì ba giao diện sao chép.
5. Route guard `RequireAccess` không mount page trái quyền. Người chưa đăng nhập được chuyển login; người có phiên nhưng thiếu quyền thấy 403. Trang chưa được mount nên không kích hoạt hook tải dữ liệu hoặc nút thao tác của trang đó.
6. Service cũng kiểm tra quyền trước đọc/ghi, không chỉ dựa vào việc ẩn menu. Gọi API dân cư với Thủ quỹ hoặc API tài chính với Ban quản trị bị từ chối trước khi đọc kho mock. Dashboard chỉ gọi nguồn dữ liệu thuộc quyền.
7. `useAuth` đăng ký thay đổi phiên bằng `useSyncExternalStore`. Khi logout/đổi user, layout được unmount/remount theo `sessionId`, xóa form, bộ lọc và dữ liệu tài nguyên riêng trong bộ nhớ. Dữ liệu nghiệp vụ persisted được giữ để account được phép sử dụng tiếp, không reset localStorage/IndexedDB.
8. Mỗi thao tác bất đồng bộ giữ guard của phiên bắt đầu, kiểm tra lại sau khi đợi và trước khi ghi. Logout hoặc đổi account vô hiệu hóa thao tác cũ, kể cả khi cùng tài khoản đăng nhập lại hoặc đang đợi Web Lock. Tác vụ đã hoàn tất ghi trước logout không bị rollback.

Để xem bản build **demo** trên PowerShell, bật biến chỉ cho lúc build rồi gỡ trong cùng phiên shell:

```powershell
$env:VITE_ENABLE_DEMO_AUTH = 'true'
$env:VITE_USE_MOCK = 'true'
npm.cmd run build
Remove-Item Env:VITE_ENABLE_DEMO_AUTH
Remove-Item Env:VITE_USE_MOCK
npm.cmd run preview
```

Đây là cờ đóng gói tại build, không phải cấu hình server và không bật được xác thực thật. Không dùng bản build demo để triển khai sản xuất. `npm.cmd run build` thông thường không bật mock login.

### Kiểm thử

```powershell
npm.cmd test
npm.cmd run test:e2e
npm.cmd run build
```

- Node test runner: kiểm thử ma trận route, role lạ, redirect, ba tài khoản, reload session, password riêng từng account, logout/đổi user, từ chối API trái quyền trước I/O và giữ snapshot. Giữ toàn bộ test nghiệp vụ Sprint 3 cũ; các test API cũ được cập nhật để đăng nhập tường minh.
- Playwright là devDependency phục vụ kiểm thử, không đổi công nghệ ứng dụng. E2E chạy Chrome đã cài, ở context/storage tách biệt; tự khởi động Vite tại `127.0.0.1:5175` và dừng khi hoàn tất. Nếu máy chưa có Google Chrome, cài Chrome hoặc điều chỉnh channel kiểm thử trước khi chạy. Không dùng hồ sơ trình duyệt của người dùng.
- E2E kiểm tra từng role: menu, dashboard, mọi URL, 403 không đọc dữ liệu, account/password, reload/logout; session lỗi/legacy; US-03 cho Admin/Manager gồm xuất TXT; Sprint 2 → US-07 một phần/đủ cho Thủ quỹ và giữ tên snapshot khi Admin xem lại; đổi account và menu mobile 390 px. Test bắt lỗi `pageerror` và `console.error`.
- Screenshot kiểm thử nằm dưới `test-results/`, được gitignore cùng `playwright-report/`. Không commit output test, `node_modules`, `dist`, `.env` hay cache.
- Dự án chưa có script/config lint; không báo lint đạt khi chưa có công cụ lint được cấu hình.

Kết quả xác minh đợt RBAC: **33/33 test Node và 12/12 test Chrome đạt; build production thành công; không có lỗi pageerror/console.error trong bộ E2E; `git diff --check` đạt**. Đã xem screenshot dashboard Manager/Treasurer và account mobile. Kiểm tra bổ sung trên bản production qua Vite preview xác nhận nút login bị khóa, danh sách demo bị ẩn và session demo trong storage bị từ chối khi không bật cờ demo. Đây là kiểm thử tự động trong môi trường mock, chưa thay thế nghiệm thu với backend thật.

### File thay đổi và trách nhiệm

| File | Nội dung |
| --- | --- |
| `src/services/permissions.js` (mới) | Ma trận quyền, route, redirect, lỗi 401/403 và chiếu dữ liệu tài chính |
| `src/services/authApi.js` (mới) | Ba account demo, phiên, subscribe, capture guard và đổi mật khẩu riêng |
| `src/hooks/useAuth.js` (mới) | Theo dõi thay đổi auth để remount/xóa dữ liệu phiên cũ |
| `src/components/RequireAccess.jsx` (mới) | Guard trước khi page và hook dữ liệu được mount |
| `src/pages/Forbidden.jsx`, `Account.jsx` (mới) | Trang 403 và thông tin account/role |
| `src/services/dashboardApi.js` (mới) | Nguồn tổng quan riêng cho dân cư và thu phí, không gọi nguồn trái quyền |
| `src/App.jsx` | Route guard, redirect đúng role, layout theo sessionId |
| `src/components/AppLayout.jsx` | Sidebar/menu nhóm theo quyền, account và vai trò hiện hành |
| `src/pages/Dashboard.jsx` | Các khối dân cư/tài chính tái sử dụng, thống kê cư trú, căn hộ tối thiểu |
| `src/pages/Login.jsx`, `ChangePassword.jsx` | Ba account demo có cờ bật, nội dung dùng cho mọi role |
| `src/pages/MonthlyFees.jsx`, `Collections.jsx`, `Reports.jsx` | Ẩn cột/tìm kiếm/modal tên chủ hộ với Thủ quỹ |
| `src/services/mockApi.js` | Guard hộ/nhân khẩu, guard khi ghi, nguồn căn hộ tối thiểu; re-export auth để tương thích import cũ |
| `src/services/feeApi.js`, `reportApi.js`, `residencyApi.js` | Guard trước I/O và checkpoint phiên, giữ snapshot gốc |
| `src/styles/sprint3.css` | Khoảng cách nhóm menu, thông tin phiên, thống kê cư trú và trang 403 |
| `tests/rbac.test.js` (mới), `tests/sprint3.test.js` | Test RBAC và hồi quy hiện có |
| `e2e/rbac.spec.js`, `playwright.config.js` (mới) | Kiểm thử Chrome tự động qua giao diện thật |
| `package.json`, `package-lock.json`, `.gitignore`, `README.md` | Script/dependency kiểm thử, bỏ qua output và hướng dẫn bàn giao |

### Backend cần tích hợp sau này

**Phân quyền frontend chỉ kiểm soát giao diện và luồng thao tác, không phải cơ chế bảo mật hoàn chỉnh.** Người dùng có thể đọc/chỉnh sửa storage và mã JavaScript của mock trong trình duyệt. Dữ liệu mock vẫn ở cùng origin; service chỉ chiếu dữ liệu tối thiểu cho UI, không tạo ranh giới bảo mật ở tầng lưu trữ.

Backend cần xác thực phiên và kiểm tra role/quyền trên từng API, lấy role từ nguồn tin cậy, từ chối role lạ và lọc dữ liệu ở server. API phục vụ thu phí cần trả thông tin căn hộ tối thiểu; API hồ sơ dân cư và API tài chính phải kiểm tra quyền độc lập. Cần cơ chế session expiry/revocation, đổi mật khẩu an toàn và kiểm tra lại quyền khi ghi transaction. Adapter backend hiện giữ cookie và endpoint sẵn có, bổ sung subscribe/capture để tương thích `useAuth`; không fallback sang mock khi login thật lỗi. Đợt này không sửa endpoint, API contract hay schema database.
