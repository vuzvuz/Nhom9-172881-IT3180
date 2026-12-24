# BlueMoon · Frontend Sprint 3

## 1. Phạm vi và căn cứ

Tiếp tục React + Vite + React Router + CSS của Sprint 1/2, thêm US-03 và US-07 (10 SP). Toàn bộ thay đổi nằm trên local, nhánh `frontend-sprint3`, tạo từ `main` tại `2c2962b`. Không commit, push, merge, sửa remote hoặc sửa backend.

Đã kiểm tra các nhánh local `frontend-sprint1`, `forntend-sprint2` và main. Main có đủ hai sprint trước. Workspace ban đầu sạch. Không thấy Elicitation Plan, Raw Findings, Epic & Feature, User Story, Product Backlog, Traceability Matrix hoặc thiết kế riêng của Vũ trong cây file hiện tại; traceability dưới đây theo yêu cầu được cung cấp. Giữ bố cục, màu sắc, font, sidebar/header và các component sẵn có.

Đã đọc `frontend/README.md`, `frontend/docs/data-contract.md`, `docs/frontend-sprint2.md` và schema `backend/database/schema.sql` qua ref có sẵn `origin/backend_sprint1`. Không checkout hay chỉnh sửa backend. Các bảng đã có: `households`, `residents`, `accounts`. Các bảng phí trong tài liệu này vẫn là đề xuất như Sprint 2.

| Story | Traceability | AC | Kết quả triển khai |
| --- | --- | --- | --- |
| US-03, EPIC-01, 5 SP | RAW-003/004; Feature 1.3; phụ thuộc US-02 | AC03-1 | Đăng ký tạm vắng cho nhân khẩu thuộc hộ, trạng thái tại Nhân khẩu chuyển Tạm vắng |
| US-03 | Như trên | AC03-2 | Tạm trú tạo/tái sử dụng nhân khẩu và tạo hồ sơ có thời hạn |
| US-07, EPIC-04, 5 SP | RAW-009/010; Feature 4.1/4.2; phụ thuộc US-06 | AC07-1 | Chọn 10/2026, xem tổng phải thu/đã thu/còn nợ và danh sách nợ từ bảng Sprint 2 |

Không có US-09, xuất báo cáo tổng hợp Excel/PDF, phương tiện, điện/nước/internet hoặc backend thật trong sprint này. Xuất TXT cư trú thuộc DoD US-03.

## 2. Màn hình và luồng

| Route | JSX | Chức năng |
| --- | --- | --- |
| `/tam-tru-tam-vang` | `Residency.jsx` | Đăng ký, tra cứu, lọc, xem chi tiết và xuất TXT cư trú |
| `/bao-cao` | `Reports.jsx` | Báo cáo theo tháng/khoảng kỳ/khoản thu; lọc trạng thái; xem phí và chuyển sang thu phí |
| `/nhan-khau` (bổ sung) | `Residents.jsx` | Thêm cột cư trú, giữ toàn bộ thao tác cũ |
| `/thu-phi?ky=2026-10&canHo=1002` (bổ sung query) | `Collections.jsx` | Nhận kỳ và từ khóa căn hộ từ báo cáo |

Tất cả route mới nằm trong cùng route xác thực của Sprint 1. Sidebar thêm Tạm trú/Tạm vắng vào Quản lý và Báo cáo thống kê vào nhóm Báo cáo; các route cũ vẫn giữ nguyên. Phiên tiếp tục là `sessionStorage`; tải lại vẫn đọc phiên hiện tại. Đăng xuất hủy phiên.

### US-03

1. Tạm trú: chọn hộ, nhập họ tên/ngày sinh/CCCD/quan hệ/ngày bắt đầu/ngày kết thúc/lý do. Form và service cùng kiểm tra dữ liệu.
2. Dùng lại nhân khẩu khi cùng CCCD, họ tên chuẩn hóa, ngày sinh và hộ. Nếu CCCD gắn thông tin khác, yêu cầu kiểm tra lại, không tự chuyển hộ hoặc sửa người cũ. Trẻ không CCCD được nhận diện bằng tên chuẩn hóa + ngày sinh + hộ.
3. Tạm vắng: chọn hộ rồi chọn đúng nhân khẩu của hộ. Đổi hộ sẽ xóa lựa chọn nhân khẩu cũ; hộ chưa có người hiển thị hướng dẫn.
4. Tạo hồ sơ và nhân khẩu mới (nếu cần) trong một lần ghi `localStorage`. Thông báo thành công, tải lại danh sách. Mở Nhân khẩu để thấy trạng thái mới.
5. Tìm không dấu theo họ tên/CCCD/căn hộ; lọc loại, thời hạn và khoảng ngày giao với thời hạn hồ sơ, tính cả hai đầu. Xem chi tiết trong modal.
6. Xuất đúng kết quả lọc thành `.txt`, UTF-8 có BOM, cột phân cách tab. Thay tab/xuống dòng trong nội dung bằng khoảng trắng để không lệch cột. Bao gồm tên, CCCD, căn hộ, loại, hai ngày và lý do.

Validation kế thừa Sprint 1: không bỏ trống trường bắt buộc; ngày lịch có thật; ngày cuối > ngày đầu; ngày sinh không tương lai; CCCD đúng 12 chữ số khi có, người từ 14 tuổi phải có CCCD; quan hệ hợp lệ; hộ/nhân khẩu tồn tại. Lý do tối đa 1.000 ký tự. Có lỗi theo trường và thông báo tiếng Việt.

### US-07

1. Lập bảng tháng ở Sprint 2 trước. Báo cáo không tự lập bảng phí hoặc tạo khoản nợ.
2. Chọn Một tháng hoặc Khoảng kỳ thu (hai đầu dạng YYYY-MM), tùy chọn một khoản thu trong các snapshot rồi bấm Xem báo cáo. Đặt lại quay về tháng 10/2026 và bộ lọc Còn nợ.
3. Tổng phải thu = tổng `amount` trong các dòng snapshot được chọn. Đã thu = tổng `amount` có receipt hợp lệ. Nợ = phải thu − đã thu. Tỷ lệ = đã thu/phải thu × 100, tổng bằng 0 thì tỷ lệ 0.
4. Receipt hợp lệ cần `date` parse được, `username`, `collector` không rỗng và `method = Tiền mặt`, đúng contract Sprint 2. Receipt thiếu trường được coi chưa thu. Backend thật cần kiểm soát tính hợp lệ khi ghi.
5. Chưa nộp = đã thu 0 và có nợ; một phần = đã thu > 0 và còn nợ; đủ = hết nợ. Một phần tính giữa nhiều dòng phí; không thu lẻ một phần của từng dòng.
6. Bảng mặc định chỉ hiện Còn nợ, có cả hộ nộp một phần. Có thể lọc Tất cả/Nộp đủ/Một phần/Chưa nộp/Còn nợ, tìm không dấu theo căn hộ/chủ hộ và xem từng khoản trong modal.
7. Bấm Đến xác nhận thu phí để mang kỳ và căn hộ sang Sprint 2. Sau khi thu, mở lại báo cáo hoặc bấm Xem báo cáo để đọc lại IndexedDB.

Mỗi dòng kết quả là `(period, householdId)`. Khi nhiều kỳ, tiền cộng toàn phạm vi, các chỉ số số căn hộ đếm duy nhất và phân loại trên tổng của hộ qua mọi kỳ. Tìm kiếm/trạng thái chỉ lọc bảng, không thay tổng tiền; phạm vi và khoản thu thay cả tổng. Bảng lịch sử dùng diện tích, tên chủ hộ, tên phí và amount đã chụp; không tính lại bằng danh mục hiện tại. Khử dòng trùng theo `(period, householdId, feeId)`, giữ dòng xuất hiện đầu; dữ liệu trùng là bất thường cần backend ngăn bằng UNIQUE.

Khoản tự nguyện chỉ có trong danh mục Sprint 2, không đưa vào báo cáo công nợ vì chưa có nghĩa vụ trong snapshot. Khoảng kỳ được lọc theo **kỳ phát sinh nghĩa vụ**, không theo ngày nhận tiền. Kỳ thiếu bảng không tạo nghĩa vụ 0 giả; giao diện đếm số kỳ đã lập. Nếu không có bảng, hiển thị chưa có dữ liệu.

## 3. Dữ liệu, service và lưu trữ

| Nguồn | Khóa | Cách mở rộng |
| --- | --- | --- |
| localStorage Sprint 1 | `bluemoon-sprint1-data-v1` | Giữ `households`, `residents`, thêm `residencyRecords` khi ghi lần đầu; không reset |
| sessionStorage Sprint 1 | `bluemoon-sprint1-session` | Giữ nguyên tài khoản demo/phiên |
| IndexedDB Sprint 2 | `bluemoon-sprint2-fees-v1`, store `fees`, key `data` | Đọc qua `feeApi.list()`, không đổi schema/version hoặc dữ liệu |

```js
// Hồ sơ persisted; không lưu dư householdId vì có thể join qua residentId.
{
  id: 'uuid', residentId: 'uuid', type: 'temporary',
  startDate: '2026-10-01', endDate: '2026-10-30', reason: 'Học tập demo',
  createdBy: 'admin', createdAt: '2026-10-01T00:00:00.000Z', requestId: 'uuid'
}
// residentApi.list()/save() bổ sung residencyStatus vào response.
// Nhân khẩu lưu cũ thiếu trạng thái vẫn hiển thị Thường trú.
```

`residencyLogic.js` chứa validation, tạo dữ liệu mới không sửa đối tượng đầu vào, suy ra trạng thái, join, lọc và tạo text. `residencyApi.js` là điểm thay thế backend cho list/get/create. `mockApi.js` có `updateDatabase`: đọc dữ liệu mới nhất, tính dữ liệu tiếp theo rồi `setItem` đúng một lần. Lỗi validation/quota không ghi từng phần. Cả tạo hộ, sửa nhân khẩu và đăng ký cư trú dùng cùng khóa Web Locks khi trình duyệt hỗ trợ để tránh ghi đè giữa tab. Khi không hỗ trợ, phần đọc/tính/ghi vẫn đồng bộ trong một lượt JS; không bảo đảm cạnh tranh nhiều tab.

Form khóa submit bằng ref ngay trong lượt xử lý và vô hiệu hóa nút khi đang lưu. `requestId` giữ ổn định khi thử lại; hồ sơ đã có cùng token sẽ được trả lại, không chèn lần nữa. Service ngăn chồng lấn thời hạn của cùng người dù khác loại. Không có seed cư trú độc lập: demo dùng đúng hộ/nhân khẩu đã có.

`reportApi.js` tách `aggregateReport`, `filterReportRows`, `validReceipt`, validation và hàm `load`. Không lưu bảng báo cáo riêng. Tổng tiền chỉ chấp nhận số nguyên an toàn; giá trị không hợp lệ/vượt giới hạn gây lỗi tải thay vì hiển thị tổng sai.

Các màn hình dùng `useResources`, `useForm`, `ResourceState`, `Feedback`, `EmptyState`, `DataTable`, `Modal`, Fields và FeeControls hiện có. Hook tài nguyên bật loading khi thay truy vấn; bỏ phản hồi cũ khi unmount/đổi truy vấn. Bảng cuộn ngang trong panel, form/bộ lọc tự xuống dòng theo màn hình nhỏ.

## 4. Thiết kế database đề xuất

**Chỉ là thiết kế để nhóm thống nhất, chưa phải schema chính thức. SQL dưới đây chỉ minh họa, chưa chạy trên database thật.** MySQL 8, utf8mb4. Giữ tên bảng/cột hộ, nhân khẩu và tài khoản đúng schema backend đã đọc.

### Các bảng và ràng buộc

Mọi trường không ghi NULL ở bảng sau đều NOT NULL. ID của backend là CHAR(36); mã demo `h1`, `KT001` chỉ dùng ở mock, không coi là quy tắc cấp UUID của server.

| Bảng | Nguồn | Cột và kiểu đề xuất | Khóa/ràng buộc/index |
| --- | --- | --- | --- |
| households | Đã có Sprint 1 | id CHAR(36), apartment_number VARCHAR(50), area DECIMAL(10,2), head_name VARCHAR(150), created_at DATETIME(3) | PK id; UNIQUE apartment_number; CHECK area > 0 |
| residents | Đã có Sprint 1 | id CHAR(36), household_id CHAR(36), full_name VARCHAR(150), birth_date DATE, national_id VARCHAR(12) NULL, relationship ENUM như Sprint 1, created_at DATETIME(3) | PK id; FK household_id → households; CHECK CCCD rỗng/null hoặc 12 chữ số |
| accounts | Đã có Sprint 1 | id CHAR(36), username VARCHAR(50), password_hash VARCHAR(255), name VARCHAR(150), created_at DATETIME(3) | PK id; UNIQUE username; không trả password_hash cho frontend |
| fee_catalog | Đề xuất Sprint 2 | id CHAR(36), name VARCHAR(150), type ENUM(required,voluntary), rate BIGINT NULL, start_period CHAR(7) NULL, end_period CHAR(7) NULL, note TEXT NULL | PK id; UNIQUE tên chuẩn hóa cần chốt collation; CHECK required ⇒ rate > 0, voluntary ⇒ rate NULL; CHECK kỳ cuối >= kỳ đầu |
| fee_sheets | Đề xuất Sprint 2 | period CHAR(7), created_at DATETIME(3) | PK period; CHECK dạng YYYY-MM; bảng đã lập không tính lại |
| fee_sheet_rates | Chuẩn hóa snapshot Sprint 2 | period CHAR(7), fee_id CHAR(36), name VARCHAR(150), rate BIGINT | PK (period, fee_id); FK period → fee_sheets; FK fee_id → fee_catalog; rate > 0 |
| fee_sheet_rows | Chuẩn hóa snapshot Sprint 2 | period CHAR(7), household_id CHAR(36), apartment_number VARCHAR(50), head_name VARCHAR(150), area DECIMAL(10,2) | PK (period, household_id); FK period → fee_sheets; FK household_id → households; area > 0 |
| charges | Đề xuất Sprint 2 | id CHAR(36), period CHAR(7), household_id CHAR(36), fee_id CHAR(36), amount BIGINT | PK id; UNIQUE (period,household_id,fee_id); composite FK (period,household_id) → fee_sheet_rows; composite FK (period,fee_id) → fee_sheet_rates; CHECK amount >= 0; INDEX (period,fee_id) |
| receipts | Đề xuất Sprint 2 | id CHAR(36), charge_id CHAR(36), collected_at DATETIME(3), account_id CHAR(36), collector_name VARCHAR(150), method ENUM('Tiền mặt') | PK id; UNIQUE charge_id; FK charge_id → charges; FK account_id → accounts; INDEX collected_at |
| residency_records | **Mới Sprint 3** | Chi tiết DDL bên dưới | FK người/tài khoản; không thêm bảng báo cáo |

Snapshot phí/hộ là dữ liệu lịch sử có chủ đích. Không JOIN danh mục hiện tại để tính tiền. Một receipt xác nhận đủ một charge; không cần cột paid_amount có thể lệch amount. FK lịch sử nên ON DELETE RESTRICT; không xóa hộ/nhân khẩu/fee đang được tham chiếu. Chuẩn hóa national_id rỗng thành NULL trước khi cân nhắc UNIQUE national_id; schema Sprint 1 chưa có UNIQUE này, cần nhóm chốt việc xử lý dữ liệu trùng trước migration.

```sql
CREATE TABLE residency_records (
  id CHAR(36) PRIMARY KEY,
  resident_id CHAR(36) NOT NULL,
  type ENUM('temporary', 'absent') NOT NULL,
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason VARCHAR(1000) NOT NULL,
  created_by CHAR(36) NOT NULL,
  created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    ON UPDATE CURRENT_TIMESTAMP(3),
  request_id CHAR(36) NOT NULL UNIQUE,
  CONSTRAINT fk_residency_resident FOREIGN KEY (resident_id)
    REFERENCES residents(id) ON DELETE RESTRICT,
  CONSTRAINT fk_residency_account FOREIGN KEY (created_by)
    REFERENCES accounts(id) ON DELETE RESTRICT,
  CHECK (end_date > start_date),
  CHECK (CHAR_LENGTH(TRIM(reason)) > 0),
  INDEX idx_residency_person_dates (resident_id, start_date, end_date),
  INDEX idx_residency_type_dates (type, start_date, end_date),
  INDEX idx_residency_created (resident_id, created_at)
);
```

Không lưu household_id trùng lặp ở residency_records; khi đổi hộ, danh sách cư trú phản ánh hộ hiện tại. Nếu nghiệp vụ cần lịch sử hộ lúc đăng ký thì nhóm cần bổ sung snapshot riêng, không tự thêm trong mock này. Trạng thái nhân khẩu suy ra từ đăng ký tạo gần nhất; không thêm cột trạng thái vào schema Sprint 1. Server nên có thứ tự tăng đơn điệu/tie-break xác định khi created_at bằng nhau để chọn lần đăng ký cuối. Nếu nhóm chọn lưu trực tiếp trạng thái, insert record + update resident phải cùng transaction, có khóa người để tránh mất cập nhật; không gửi hai request rời từ frontend.

Luồng backend đề xuất: BEGIN → khóa nhân khẩu/hộ tương ứng → kiểm tra identity/đăng ký chồng lấn → tạo người nếu cần → insert hồ sơ → COMMIT. Khóa theo người trước kiểm tra chồng lấn (CHECK không thể tự ngăn chồng lấn giữa hai hàng). Khi tạo người mới có CCCD cần UNIQUE hoặc cơ chế khóa identity để xử lý hai request đồng thời. Trẻ không CCCD cần nhóm chốt quy tắc nhận diện; không dùng tên/ngày sinh làm khóa chính.

### ERD

```mermaid
erDiagram
  households ||--o{ residents : "đã có S1"
  residents ||--o{ residency_records : "mới S3"
  accounts ||--o{ residency_records : "người ghi nhận"
  households ||--o{ fee_sheet_rows : "snapshot đề xuất S2"
  fee_sheets ||--o{ fee_sheet_rows : "đề xuất S2"
  fee_sheets ||--o{ fee_sheet_rates : "đề xuất S2"
  fee_catalog ||--o{ fee_sheet_rates : "snapshot tên và đơn giá"
  fee_sheet_rows ||--o{ charges : "kỳ và hộ"
  fee_sheet_rates ||--o{ charges : "kỳ và phí"
  charges ||--o| receipts : "tối đa một lần thu đủ"
  accounts ||--o{ receipts : "người thu"
  residency_records {
    char36 id PK
    char36 resident_id FK
    enum type
    date start_date
    date end_date
    varchar1000 reason
    char36 created_by FK
    char36 request_id UK
  }
```

### SQL báo cáo (minh họa, không thực thi)

`:from_period`, `:to_period` là tham số bind ở backend dạng YYYY-MM; một tháng đặt hai giá trị bằng nhau. `:fee_id` NULL lấy tất cả. Không lấy ngày thu làm khoảng kỳ. FK, UNIQUE charge và UNIQUE receipt ở trên bảo đảm JOIN không nhân bản. Không JOIN residents vào báo cáo vì một hộ có nhiều người sẽ nhân tiền.

```sql
-- 1/2/3: tổng phải thu, đã thu và còn nợ, không đếm lại đơn giá hiện hành.
WITH scoped AS (
  SELECT c.id, c.amount,
    CASE WHEN r.id IS NOT NULL THEN c.amount ELSE 0 END AS paid
  FROM charges c
  LEFT JOIN receipts r ON r.charge_id = c.id
  WHERE c.period BETWEEN :from_period AND :to_period
    AND (:fee_id IS NULL OR c.fee_id = :fee_id)
)
SELECT COALESCE(SUM(amount), 0) AS total,
       COALESCE(SUM(paid), 0) AS paid,
       COALESCE(SUM(amount - paid), 0) AS debt
FROM scoped;

-- 4/5/6: một dòng/hộ/kỳ, hỗ trợ tháng, khoảng kỳ và khoản thu.
WITH by_home AS (
  SELECT c.period, c.household_id, SUM(c.amount) AS total,
    SUM(CASE WHEN r.id IS NOT NULL THEN c.amount ELSE 0 END) AS paid
  FROM charges c
  LEFT JOIN receipts r ON r.charge_id = c.id
  WHERE c.period BETWEEN :from_period AND :to_period
    AND (:fee_id IS NULL OR c.fee_id = :fee_id)
  GROUP BY c.period, c.household_id
), classified AS (
  SELECT b.*, b.total - b.paid AS debt,
    CASE WHEN b.paid >= b.total THEN 'paid'
         WHEN b.paid > 0 THEN 'partial' ELSE 'unpaid' END AS status
  FROM by_home b
)
SELECT b.*, h.apartment_number, h.head_name, h.area
FROM classified b
JOIN fee_sheet_rows h ON h.period = b.period AND h.household_id = b.household_id
WHERE (:status IS NULL OR b.status = :status
       OR (:status = 'debt' AND b.debt > 0))
ORDER BY b.period, h.apartment_number;
```

`:status='paid'` lấy đã đủ; `'partial'` lấy một phần; `'unpaid'` lấy chưa nộp; `'debt'` lấy cả một phần và chưa nộp. Để đếm hộ duy nhất trên nhiều kỳ, nhóm by_home thêm một lần theo household_id (bỏ period), rồi phân loại trên SUM(total)/SUM(paid), không COUNT các dòng theo kỳ. Backend phải có receipt hợp lệ khi lưu (NOT NULL/FK), không dùng phép JOIN nhiều receipt rồi SUM. Nếu lịch sử sau này có nhiều giao dịch một charge, phải tổng hợp chúng về một dòng/charge trước JOIN; sprint này chưa hỗ trợ mô hình đó.

## 5. API Contract đề xuất

Các endpoint mới dưới `/api` theo Sprint 1/2, chưa có HTTP server thực thi. Mock dùng các method service tương ứng. API cần phiên hợp lệ; createdBy lấy từ phiên server, không tin dữ liệu client. Ngày nghiệp vụ là chuỗi YYYY-MM-DD, kỳ YYYY-MM; thời điểm truyền ISO UTC; tiền number nguyên VNĐ trong giới hạn an toàn JavaScript; ID string UUID do backend cấp. API đọc không trả password/hash.

| Method / endpoint | Query/body | Response thành công |
| --- | --- | --- |
| GET `/api/residency-records` | q?: string; type?: temporary/absent; term?: upcoming/active/expired; from?,to?: date | 200 `{items: ResidencyRow[]}`; lọc khoảng giao như UI |
| GET `/api/residency-records/:id` | id: string | 200 `ResidencyRow` |
| POST `/api/residency-records` | type, householdId, startDate, endDate, reason, requestId; absent cần residentId; temporary cần fullName,birthDate,nationalId,relationship | 201 `{record, resident}`; retry token đã có trả 200 cùng kết quả |
| GET `/api/reports/fees` | mode: month/range; period hoặc from,to (year-month); feeId?: string | 200 `FeeReport` như ví dụ; không có kỳ trả totals 0, rows/periods rỗng |
| GET `/api/reports/debts` | phạm vi như trên; q?: string | 200 report cùng tổng theo phạm vi, rows chỉ debt > 0 |
| GET `/api/residents` (mở rộng) | contract S1 | 200 resident[] thêm residencyStatus: Thường trú/Tạm trú/Tạm vắng |

ResidencyRow có các trường persisted, thêm fullName:string, nationalId:string (có thể rỗng), householdId:string, apartmentNumber:string, birthDate:date, relationship:string, term:enum. Response POST trả cả resident để frontend có thể đồng bộ, mock UI hiện tải lại resource sau tạo. `createdBy` response có thể là username hiển thị; FK MySQL lưu accounts.id, cần backend ánh xạ rõ.

```json
{
  "type": "temporary",
  "householdId": "uuid-household",
  "fullName": "Cư Dân Demo",
  "birthDate": "2020-01-01",
  "nationalId": "",
  "relationship": "Con",
  "startDate": "2026-10-01",
  "endDate": "2026-10-30",
  "reason": "Học tập demo",
  "requestId": "uuid-request"
}
```

Response POST ví dụ (rút gọn tên UUID để dễ đọc, server thật trả UUID):

```json
{
  "record": {
    "id": "uuid-record", "residentId": "uuid-resident", "type": "temporary",
    "startDate": "2026-10-01", "endDate": "2026-10-30", "reason": "Học tập demo",
    "createdBy": "admin", "createdAt": "2026-10-01T00:00:00.000Z", "requestId": "uuid-request"
  },
  "resident": {
    "id": "uuid-resident", "householdId": "uuid-household", "fullName": "Cư Dân Demo",
    "birthDate": "2020-01-01", "nationalId": "", "relationship": "Con", "residencyStatus": "Tạm trú"
  }
}
```

Body tạm vắng:

```json
{
  "type": "absent", "householdId": "uuid-household", "residentId": "uuid-resident",
  "startDate": "2026-12-06", "endDate": "2026-12-20", "reason": "Công tác demo", "requestId": "uuid-request-2"
}
```

GET `/api/reports/fees?mode=month&period=2026-10` ví dụ một căn hộ đã nộp dịch vụ:

```json
{
  "periods": ["2026-10"], "total": 1360000, "paid": 800000, "debt": 560000,
  "rate": 58.82352941176471, "householdCount": 1, "paidCount": 0, "debtCount": 1, "unpaidCount": 0,
  "fees": [{"id":"service","name":"Dịch vụ","rate":10000},{"id":"management","name":"Quản lý","rate":7000}],
  "rows": [{
    "householdId": "uuid-household", "apartmentNumber": "1002", "headName": "Hộ Demo", "area": 80,
    "period": "2026-10", "total": 1360000, "paid": 800000, "debt": 560000, "status": "partial",
    "lines": [
      {"feeId":"service","name":"Dịch vụ","amount":800000,"paid":true,"receipt":{"date":"2026-10-15T02:00:00Z","username":"admin","collector":"Demo","method":"Tiền mặt"}},
      {"feeId":"management","name":"Quản lý","amount":560000,"paid":false,"receipt":null}
    ]
  }]
}
```

Khoảng kỳ: `/api/reports/fees?mode=range&from=2026-09&to=2026-10&feeId=uuid-fee`. `fees` là các snapshot khoản thu có thể chọn, `rows` nhóm kỳ + hộ. Phần trăm có thể là số thực, frontend định dạng một chữ số thập phân.

Lỗi thống nhất: `{message:string, fields?:Record<string,string>}`. 400: query/kỳ sai; 401: “Vui lòng đăng nhập lại.”; 404: “Không tìm thấy hồ sơ cư trú.”; 409: identity/đăng ký chồng lấn hoặc token dùng cho payload khác (backend cần so sánh payload); 422: lỗi trường; 500/503: lỗi server/lưu trữ. Mock lỗi storage được catch ở form, read error hiển thị Thử lại. Không công bố trạng thái HTTP giả cho lời gọi mock JavaScript.

```json
{"message":"Vui lòng kiểm tra các trường được đánh dấu.","fields":{"endDate":"Ngày kết thúc phải lớn hơn ngày bắt đầu."}}
```

## 6. Chạy và demo trên Windows

```powershell
cd C:\Users\Admin\Desktop\IT3180\sprint1\nhom9cnpm\frontend
npm.cmd ci
npm.cmd test
npm.cmd run build
npm.cmd run dev
```

Node.js 20.19+ nhánh 20 hoặc >=22.12. Mở URL Vite in ra (thường http://localhost:5173). Tài khoản `admin` / `BlueMoon123!`. Trong phiên kiểm tra của agent, server chạy tại **http://127.0.0.1:5173**; localhost và 127.0.0.1 có storage riêng. Dùng cùng origin để xem đúng dữ liệu demo đã lưu. Không xóa localStorage/IndexedDB để chuyển sprint.

### Demo cư trú

1. Đăng nhập → Tạm trú/Tạm vắng → Đăng ký tạm trú. Chọn A-101, nhập “Cư Dân Demo”, sinh 01/01/2020, CCCD trống, quan hệ Con; chọn ngày cuối sau ngày đầu và lý do demo.
2. Xác nhận → xem dòng mới, mở chi tiết → Nhân khẩu → kiểm tra người mới và trạng thái Tạm trú.
3. Đăng ký tạm vắng → chọn A-101 → chọn Nguyễn Văn Minh. Nhập thời hạn/lý do → xác nhận → kiểm tra Nhân khẩu có Tạm vắng.
4. Thử đổi hộ trong form, bỏ trống trường, ngày cuối bằng/trước ngày đầu, CCCD sai. Form giữ dữ liệu và hiển thị lỗi.
5. Tìm `cu dan`, lọc loại và khoảng ngày, Xuất danh sách → mở TXT bằng Notepad. Tải lại trang → hồ sơ còn nguyên.

### Demo thu phí và báo cáo

1. Theo Sprint 2, thêm Phí dịch vụ 10000 và Phí quản lý 7000, bắt buộc, áp dụng 10/2026; không tạo lại nếu đã có.
2. Bảng phí tháng → 10/2026 → xem trước và lập bảng (nếu kỳ chưa được lập). Căn 1002 diện tích 80 có tổng 1.360.000 ₫. Nếu dữ liệu trình duyệt cũ thiếu 1002, thêm hộ qua màn hình hộ trước khi chốt.
3. Báo cáo → 10/2026 → Xem báo cáo → tìm 1002, xem chi tiết. Chưa thu thì nợ 1.360.000 ₫.
4. Từ chi tiết → Đến xác nhận thu phí → thu dịch vụ 800.000 ₫. Trở lại báo cáo, xem lại: hộ một phần, nợ 560.000 ₫ và có trong Còn nợ.
5. Thu nốt 560.000 ₫ → báo cáo Đã nộp đủ, nợ 0. Tổng toàn tòa tùy các hộ/đơn giá đã tạo, không bằng riêng căn 1002.
6. Thử tháng chưa lập; khoảng 09–10/2026; chọn riêng khoản thu; tìm chủ hộ không dấu; đổi đơn giá trong danh mục sau chốt để xác nhận kỳ lịch sử không bị tính lại.

## 7. Kiểm thử và giới hạn xác minh

`npm.cmd test`: dùng Node test runner sẵn có, không thêm thư viện. **16 nhóm test tự động đã đạt** trên Node 26.13.1. Bộ test API dùng storage trong bộ nhớ, kiểm tra cả nhánh không có Web Locks và nhánh có bộ xếp hàng Web Locks giả lập; không giả định Node Web Locks là browser. Không chạy test trên dữ liệu thật của người dùng. `npm.cmd run build`: đã thành công với Vite 7.3.8; `git diff --check` không phát hiện lỗi khoảng trắng.

| Nhóm | Kết quả tự động | Kiểm tra UI/UAT còn cần |
| --- | --- | --- |
| US-03 ngày/validation | Đạt: ngày bằng/đảo/thiếu/sai lịch/năm nhuận, bắt buộc, sinh tương lai, CCCD, dưới 14, FK | Đối chiếu hiển thị lỗi và dùng bàn phím trên thiết bị thật |
| US-03 tạo/trạng thái | Đạt: tạo người + record, tạm vắng, dùng lại identity, overlap, retry token | Thao tác đủ hai form trên browser |
| US-03 tìm/lọc/xuất | Đạt: không dấu, loại/khoảng giao, nội dung TXT có BOM/đủ cột | Thử tải file thực và mở Notepad |
| US-03 lưu trữ | Đạt: API đọc lại bản ghi, lỗi ghi giữ dữ liệu nguyên vẹn, sửa người/thêm hộ giữ hồ sơ; ba thao tác đồng thời dùng cùng khóa giả lập không mất dữ liệu | Reload browser và cạnh tranh nhiều tab/Web Locks thực |
| US-07 tổng hợp | Đạt: 1.360.000 → thu 800.000 → nợ 560.000 → thu đủ; phân loại và danh sách nợ | Thu thực qua UI Sprint 2 và đọc lại từ IndexedDB |
| US-07 bộ lọc | Đạt: kỳ, nhiều kỳ, khoản thu, tìm không dấu, thiếu kỳ, kỳ sai | Đối chiếu thao tác lọc trên browser |
| US-07 lịch sử | Đạt: không nhân đôi dòng, không tính quỹ tự nguyện, snapshot không theo giá mới | Đối chiếu kỳ đã chốt với dữ liệu sử dụng thực |
| Hồi quy Sprint 1 | Đạt test API: thêm hộ, sửa người giữ cư trú; đăng nhập đúng/sai, đổi mật khẩu, đăng xuất và đăng nhập mật khẩu mới | CRUD và toàn bộ thao tác tài khoản trên UI |
| Hồi quy Sprint 2 | buildSheet thật được dùng trong test | Danh mục, lập kỳ, thu phí đủ luồng trên IndexedDB |

Đã quan sát trên Chrome: route cư trú chưa đăng nhập chuyển sang đăng nhập; đăng nhập bằng tài khoản demo trả lại trang cư trú; trang cư trú rỗng và bộ lọc hiển thị; layout ở cửa sổ rộng khoảng 825 px dùng menu thu gọn. Đã thấy Dashboard desktop và sidebar chứa hai mục mới. Việc điều khiển kiểm thử bị gián đoạn bởi thao tác người dùng trên cửa sổ, nên chưa xác nhận đầy đủ form thành công, tải TXT, báo cáo với IndexedDB, viewport mobile 375 px hoặc console runtime. Đây là các bước kiểm tra thủ công còn lại, **chưa phải hoàn thành UAT**. Có loading/error/empty trong JSX nhưng chưa chủ động gây lỗi trình duyệt để xác minh mọi trạng thái.

## 8. Giả định cần nhóm chốt

- Trạng thái cư trú dùng **lần đăng ký gần nhất**, đổi ngay khi xác nhận kể cả đăng ký tương lai hoặc quá khứ. Hết hạn chỉ đổi nhãn thời hạn, không tự hoàn nguyên trạng thái, xóa người hoặc kết thúc cư trú. Đây là giả định demo, chưa phải quy tắc chính thức. Cần chốt thời điểm hiệu lực và quy trình trở về/kết thúc.
- Chặn mọi đăng ký có thời hạn giao nhau cho cùng người, kể cả hai loại khác nhau; hai đầu thời hạn tính bao gồm. Muốn cho phép tạm vắng trong thời gian tạm trú cần nghiệp vụ riêng.
- Identity không CCCD theo tên/ngày sinh/hộ có thể gộp hai người trùng thông tin. Cần chính sách định danh backend chính thức.
- Dữ liệu cư trú dùng hộ hiện tại của người, không giữ lịch sử chuyển hộ. Chưa có sửa/hủy hồ sơ cư trú trong phạm vi.
- Ngày hiển thị theo múi giờ trình duyệt; khi backend tích hợp cần thống nhất Asia/Ho_Chi_Minh. Timestamp lưu ISO UTC.
- Một đợt thu hiện tương ứng một bảng kỳ tháng; lọc khoảng thời gian ở báo cáo là khoảng **kỳ tháng**, không phải báo cáo dòng tiền theo ngày thu.
- Mock local, dữ liệu giả; không phân quyền BQT/thủ quỹ thật, không gọi HTTP, không có phân trang server. Cần thay service, bổ sung xác thực/transaction/constraint phía backend trước dùng thật.
- LocalStorage có giới hạn dung lượng; khi quota/storage bị chặn hiển thị lỗi và không reset. Browser không hỗ trợ Web Locks chưa đảm bảo đa tab đồng thời. Không có đồng bộ realtime; mở lại trang hoặc Xem báo cáo để nạp mới.

## 9. File bàn giao

```text
frontend/
  src/
    components/  # AppLayout thêm menu, tái sử dụng toàn bộ component khác
    data/        # dữ liệu Sprint 1/2 giữ nguyên
    hooks/       # useForm khóa submit, useResources loading khi đổi truy vấn
    pages/       # giữ các trang S1/2, thêm Residency.jsx và Reports.jsx
    services/    # mockApi, feeApi, validation và 3 file Sprint 3 bên dưới
      residencyLogic.js
      residencyApi.js
      reportApi.js
    styles/      # thêm sprint3.css, giữ base/app/fees.css
    utils/       # format hiện có
  tests/sprint3.test.js
  README.md
  package.json   # thêm npm test, không thêm dependency
docs/frontend-sprint3.md
```

Tạo mới: hai page, ba service/logic, CSS Sprint 3, một file test và tài liệu này. Chỉnh sửa: App.jsx, AppLayout.jsx, Residents.jsx, Collections.jsx, mockApi.js, useForm.js, useResources.js, package.json, frontend/README.md. Các file backend/schema và dữ liệu mẫu cũ không chỉnh sửa. Không thêm package dependency hay file build vào Git.
