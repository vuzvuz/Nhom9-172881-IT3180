## Mô tả thay đổi
<!-- Nêu ngắn gọn mục tiêu của PR và các tệp/chức năng chính bị ảnh hưởng -->

- Liên kết User Story / Issue: `US-...` / `Fixes #...`

## Loại thay đổi
- [ ] `feat`: Tính năng mới
- [ ] `fix`: Sửa lỗi (`BUG-...`)
- [ ] `refactor`: Tái cấu trúc mã nguồn
- [ ] `test`: Bổ sung / cập nhật kiểm thử
- [ ] `docs`: Cập nhật tài liệu
- [ ] `chore` / `ci`: Cấu hình, CI/CD

## Khai báo sử dụng AI (theo quy ước IT3180)
- **Mức độ AI:** `0` (Tự làm) / `1` (AI hỗ trợ) / `2` (Cùng thực hiện) / `3` (AI thực hiện chính)
- **Mã Nhật ký AI (Phụ lục A):** `AI-...` (hoặc `Không áp dụng`)
- **Cách kiểm chứng đầu ra:** <!-- Đã tự đọc hiểu, chạy test tự động, kiểm thử thủ công... -->

## Checklist trước khi yêu cầu Review
- [ ] Mã nguồn đã chạy `npm test` (Backend/Frontend) và `npm run build` (Frontend) thành công.
- [ ] Không commit `.env`, `node_modules/`, mật khẩu thật hay dữ liệu cá nhân thật (PII).
- [ ] Đã tự giải thích và kiểm chứng toàn bộ phần mã/tài liệu thay đổi (kể cả phần có AI hỗ trợ).
- [ ] Đã gán ít nhất 01 Reviewer khác tác giả để rà soát trước khi merge.
