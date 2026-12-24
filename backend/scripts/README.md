# Sao lưu và khôi phục Database

Thư mục này chứa các PowerShell script hỗ trợ sao lưu và khôi phục database MySQL của hệ thống BlueMoon.

## 1. Yêu cầu môi trường

Trước khi sử dụng các script, cần đảm bảo:

- Đã cài đặt Windows PowerShell.
- Đã cài đặt MySQL 8.0 trở lên.
- `mysql.exe` và `mysqldump.exe` đã được thêm vào biến môi trường `PATH`.
- File `.env` đã được cấu hình chính xác.
- MySQL Server đang hoạt động.

File `.env` phải nằm trong thư mục `backend/` và có các biến môi trường sau:

```env
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=mat_khau_mysql_cua_ban
DB_NAME=bluemoon
```

Trong đó:

- `DB_HOST`: Địa chỉ máy chủ MySQL, mặc định là `127.0.0.1`.
- `DB_PORT`: Cổng kết nối MySQL, mặc định là `3306`.
- `DB_USER`: Tên tài khoản MySQL.
- `DB_PASSWORD`: Mật khẩu tài khoản MySQL.
- `DB_NAME`: Tên database cần sao lưu hoặc khôi phục, mặc định là `bluemoon`.

## 2. Sao lưu Database

Mở PowerShell tại thư mục `backend/` và chạy:

```powershell
.\scripts\backup.ps1
```

Script sẽ thực hiện các công việc:

1. Đọc thông tin kết nối database từ file `.env`.
2. Kiểm tra sự tồn tại của bảng `sessions`.
3. Tạo thư mục `backups/` nếu thư mục chưa tồn tại.
4. Sử dụng `mysqldump` để sao lưu database.
5. Kiểm tra file sao lưu có tồn tại và không bị rỗng.

Các file sao lưu được lưu tại:

```text
backend/backups/
```

Tên file có định dạng:

```text
{DB_NAME}_yyyyMMdd_HHmmss.sql
```

Ví dụ:

```text
bluemoon_20261225_013000.sql
```

File sao lưu bao gồm:

- Cấu trúc các bảng.
- Dữ liệu trong database.
- Stored procedures.
- Triggers.
- Events.

**Lưu ý:** Bảng `sessions` được loại trừ khỏi quá trình sao lưu vì đây là dữ liệu phiên đăng nhập tạm thời, không phải dữ liệu nghiệp vụ. Việc khôi phục session cũ có thể khiến các phiên đăng nhập đã hết hạn hoặc bị thu hồi trước đó được khôi phục ngoài ý muốn.

## 3. Khôi phục Database

<text></text>

**Cảnh báo:** Quá trình khôi phục sẽ xóa và tạo lại database đích. Dữ liệu hiện có trong database có thể bị thay thế.

Trước khi thực hiện:

- Dừng backend server.
- Đảm bảo file backup hợp lệ.
- Kiểm tra `DB_NAME` trong `.env` để chắc chắn đang thao tác trên đúng database.

### 3.1. Khôi phục bản sao lưu mới nhất

Chạy:

```powershell
.\scripts\restore.ps1
```

Nếu không chỉ định file sao lưu, script sẽ tự động tìm file backup mới nhất trong `backend/backups/`, có tên phù hợp với database được cấu hình trong `.env`.

### 3.2. Khôi phục từ một file cụ thể

Chạy:

```powershell
.\scripts\restore.ps1 -BackupFile ".\backups\bluemoon_20261225_013000.sql"
```

Script sẽ hiển thị tên database và file backup được sử dụng, sau đó yêu cầu xác nhận.

Nhập chính xác tên database để tiếp tục khôi phục.

Nếu nhập sai hoặc không xác nhận, quá trình khôi phục sẽ bị hủy.

## 4. Xử lý bảng Sessions

Bảng `sessions` không được sao lưu và khôi phục.

Lý do:

- Bảng này lưu trạng thái các phiên đăng nhập tạm thời.
- Khôi phục session cũ có thể làm sống lại những phiên đăng nhập đã bị vô hiệu hóa.
- Không cần khôi phục dữ liệu session để hệ thống hoạt động bình thường.

Sau khi khôi phục database, backend sẽ tự tạo lại bảng `sessions` khi khởi động.

Người dùng cần đăng nhập lại sau khi database được khôi phục.

## 5. Xử lý lỗi thường gặp

| Lỗi | Nguyên nhân và cách xử lý |
|---|---|
| `Cannot find .env file` | Kiểm tra file `.env` có nằm trong thư mục `backend/` hay không. |
| `Missing DB_USER in .env file` | Bổ sung biến `DB_USER` trong `.env`. |
| `Missing DB_PASSWORD in .env file` | Bổ sung biến `DB_PASSWORD` trong `.env`. |
| `mysql.exe not found` | Thêm thư mục `bin` của MySQL vào biến môi trường `PATH`. |
| `mysqldump.exe not found` | Thêm thư mục `bin` của MySQL vào biến môi trường `PATH`. |
| `Cannot check database tables` | Kiểm tra MySQL Server và quyền truy cập database. |
| `No backup file found` | Chưa có file backup phù hợp trong thư mục `backups/`. |
| `Restore failed` | Kiểm tra file backup, kết nối MySQL và quyền của tài khoản database. |

## 6. Lưu ý bảo mật và sử dụng

- Không commit file `.env` hoặc các file backup chứa dữ liệu thực tế lên Git.
- Nên lưu trữ bản sao lưu ở vị trí an toàn.
- Kiểm tra kỹ tên database trước khi khôi phục.
- Luôn dừng backend trước khi thực hiện restore.
- Script sử dụng biến môi trường `MYSQL_PWD` tạm thời để truyền mật khẩu cho công cụ MySQL và khôi phục giá trị biến môi trường ban đầu sau khi hoàn tất.