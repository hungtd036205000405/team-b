# Kịp giờ ăn trưa · Team B

Ứng dụng tìm quán ăn gần Đại học Bách khoa Hà Nội theo giờ học, giá, khoảng cách và đánh giá; hỗ trợ tạo nhóm để bình chọn.

## Chạy local

Cần Node.js 18 trở lên. Sao chép `.env.example` thành `.env`, điền cấu hình Supabase theo hướng dẫn bên dưới, sau đó chạy:

```bash
npm start
```

Mở `http://localhost:4173`. Nếu chưa có `.env`, app chạy bằng dữ liệu local để xem thử; đánh giá và nhóm lúc đó lưu trong `data/store.json`.

## Kết nối Supabase

1. Tạo một project Supabase.
2. Mở **SQL Editor**, chạy nội dung `supabase/schema.sql`.
3. Sao chép `.env.example` thành `.env`.
4. Điền `SUPABASE_URL` và key server-side dạng `sb_secret_...` (hoặc legacy `service_role` JWT) vào `SUPABASE_SERVICE_ROLE_KEY` trong `.env`, lấy tại **Project Settings → API Keys**. Chỉ dùng key bí mật ở server; không đặt key này trong `public/` hoặc chia sẻ công khai.
5. Chạy lại `npm start`. Khi khởi động, server thêm dữ liệu quán và review mẫu nếu chưa có, rồi tải restaurants, reviews và nhóm từ Supabase.

Các đánh giá mới được ghi vào `reviews`; trạng thái phòng nhóm được ghi vào `lunch_groups`. Dữ liệu quán ban đầu nằm trong `data/restaurants.js` và được nạp một lần vào project Supabase. Hai mươi bốn quán bổ sung cùng review và ba phòng nhóm minh họa đều có nhãn demo để phân biệt với nội dung thực tế.

## Dữ liệu và quyền truy cập

Server Node gọi Supabase REST API bằng service role key từ `.env`. Các bảng bật RLS và không có policy truy cập công khai. Không commit `.env` hoặc chia sẻ service role key.
