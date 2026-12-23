# Kịp giờ ăn trưa · Team B

Ứng dụng tìm quán ăn gần Đại học Bách khoa Hà Nội theo giờ học, giá, khoảng cách và đánh giá; hỗ trợ tạo nhóm để bình chọn.

## Chạy local

Cần Node.js 18 trở lên. Sao chép `.env.example` thành `.env`, điền cấu hình Supabase theo hướng dẫn bên dưới, sau đó chạy:

```bash
npm install
npm start
```

Mở `http://localhost:4173`. Nếu chưa có `.env`, app chạy bằng dữ liệu local để xem thử; đánh giá và nhóm lúc đó lưu trong `data/store.json`.

## Kết nối Supabase

1. Tạo một project Supabase.
2. Mở **SQL Editor**, chạy lần lượt `supabase/schema.sql`, `supabase/migration_v2.sql`, `supabase/migration_v3.sql` `supabase/migration_v4.sql`, `supabase/migration_v5.sql` và `supabase/migration_v6.sql`. Với project hiện có, chạy migration v4 để hỗ trợ ảnh đánh giá, v5 để hỗ trợ ảnh thực đơn, v6 để gán chủ quán.
3. Sao chép `.env.example` thành `.env`.
4. Điền `SUPABASE_URL` và key server-side dạng `sb_secret_...` (hoặc legacy `service_role` JWT) vào `SUPABASE_SERVICE_ROLE_KEY` trong `.env`, lấy tại **Project Settings → API Keys**. Chỉ dùng key bí mật ở server; không đặt key này trong `public/` hoặc chia sẻ công khai.
5. Chạy lại `npm start`. Khi khởi động, server thêm dữ liệu quán và review mẫu nếu chưa có, rồi tải restaurants, reviews và nhóm từ Supabase.

Các đánh giá mới được ghi vào `reviews`; trạng thái phòng nhóm được ghi vào `lunch_groups`. Dữ liệu quán ban đầu nằm trong `data/restaurants.js` và được nạp một lần vào project Supabase. Hai mươi bốn quán bổ sung cùng review và ba phòng nhóm minh họa đều có nhãn demo để phân biệt với nội dung thực tế.

## Dữ liệu quán và tòa nhà

- `data/restaurants.js`: 22 quán có thật quanh ĐHBK Hà Nội. Tên, vị trí lấy từ OpenStreetMap (© OpenStreetMap contributors) hoặc Foody / các bài tổng hợp quán quanh Bách Khoa (vị trí ước lượng theo số nhà). **Thực đơn, giá từng món, thời gian phục vụ là số liệu tham khảo; ảnh món là ảnh minh họa; đánh giá đi kèm ghi rõ "(đánh giá mẫu)".** Nên thay bằng dữ liệu khảo sát thực tế khi có.
- Tọa độ các tòa giảng đường (D3–D9, C1–C10, B1, TC, Thư viện Tạ Quang Bửu) lấy từ OpenStreetMap, khai báo trong `BUILDINGS` ở `server.js`.
- `data/legacy-restaurants.js`: quán tự đặt của bản MVP cũ. Vẫn nằm trong database (cùng đánh giá) nhưng server không hiển thị nữa.
- Sau khi sửa `data/restaurants.js`, chạy `npm run sync-data` để upsert quán, đánh giá mẫu và 3 nhóm demo lên Supabase. Lệnh này chỉ thêm/cập nhật, không xóa dữ liệu.

## Dữ liệu và quyền truy cập

Server Node gọi Supabase REST API bằng service role key từ `.env`. Các bảng bật RLS và không có policy truy cập công khai. Không commit `.env` hoặc chia sẻ service role key.

### Chủ quán cập nhật tình hình quán

Chỉ tài khoản chủ quán mới cập nhật được độ đông và số chỗ trống; sinh viên chỉ xem. Người dùng không tự nhận quyền được, quản trị gán bằng lệnh (cần đã chạy migration v6 và tài khoản đã đăng ký):

- `npm run set-owner`: xem mã các quán.
- `npm run set-owner -- <tên đăng nhập> <mã quán> [mã quán khác]`: gán quán (thay toàn bộ danh sách cũ).
- `npm run set-owner -- <tên đăng nhập> --none`: thu hồi quyền.

Chủ quán cập nhật ở mục **Quán của tôi** trong trang tài khoản, hoặc trong chi tiết quán của mình.

### Chuẩn bị demo

- `npm run demo-setup`: tạo tài khoản sinh viên demo và các tài khoản chủ quán , gán quán và đặt một mật khẩu chung cho tất cả. Mật khẩu lấy từ `DEMO_PASSWORD` trong `.env` hoặc sinh ngẫu nhiên, ghi vào `demo-accounts.local.txt` (không commit).
- `npm run demo-status`: các chủ quán demo cập nhật tình hình với nhiều mức khác nhau. Đây là **dữ liệu dàn dựng để demo**, hiển thị 60 phút; chạy khoảng 10 phút trước khi trình bày.

## Phase 2 sau phỏng vấn lần 2

- Gợi ý cá nhân và nhóm dùng thời gian còn dư sau dự phòng 8 phút; có thể chọn tòa học tiếp theo. Người tham gia nhóm cập nhật điều kiện riêng để tính danh sách chung.
- Trưởng nhóm đặt hạn biểu quyết. Khi hết hạn, phòng khóa bỏ phiếu và hiển thị lời nhắc chốt quán khi trưởng nhóm đang mở phòng.
- Thời gian lên món và ăn của từng món (`prepMinutes`, `eatMinutes`) là ước lượng theo loại món, dùng để tính món nào kịp giờ; giao diện ghi rõ là ước lượng. Ảnh thực đơn mẫu và số liệu độ đông ước tính cần được kiểm chứng bằng dữ liệu thực tế. Chỉ hiển thị dự báo có nguồn, thời điểm cập nhật và số liệu theo giờ trong `crowd_profile` (mỗi mục gồm `startHour`, `endHour`, `level`, `waitMinutes` theo giờ Việt Nam).
- Ảnh đánh giá JPEG/PNG/WebP tối đa 250 KB.
- Chạy kiểm thử API với `npm test`. Kiểm thử trình duyệt desktop và mobile: `npm install`, `npx playwright install chromium`, sau đó `npm run test:browser`. Có thể chỉ định trình duyệt đã cài bằng biến môi trường `BROWSER_EXECUTABLE`.

Khôi phục mật khẩu qua email yêu cầu cấu hình `SMTP_URL`, `MAIL_FROM` và `APP_URL` trong `.env`. Khi thiếu cấu hình, API trả trạng thái 503 và giao diện thông báo rõ dịch vụ chưa sẵn sàng.

Hướng dẫn tương tác gồm hai tour riêng cho tab Tìm quán và Nhóm ăn. Mỗi tour tự mở lần đầu khi vào tab tương ứng trên trình duyệt. Người dùng có thể quay lại, bỏ qua hoặc xem lại bằng nút dấu hỏi ở góc dưới bên phải tab và trong Cài đặt (Cá nhân). Các màn hình phòng trong hướng dẫn sử dụng dữ liệu minh họa.

Sau khi ăn xong, trưởng nhóm bấm **Ăn xong · Kết thúc phòng**. Phòng sẽ đóng cho tất cả thành viên, được bỏ khỏi danh sách nhóm và mã mời cũ hết hiệu lực. Mỗi bữa ăn mới tạo một phòng mới.
