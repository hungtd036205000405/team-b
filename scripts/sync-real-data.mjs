// Đồng bộ bộ quán thật (data/restaurants.js) và 3 nhóm demo lên Supabase.
// Chỉ thêm/cập nhật (upsert), KHÔNG xóa quán, đánh giá hay nhóm nào đang có.
// Chạy: npm run sync-data   (cần .env có SUPABASE_URL và SUPABASE_SERVICE_ROLE_KEY)
import { syncSeedData } from "../data/supabase.js";
import { restaurants } from "../data/restaurants.js";
import { demoGroups } from "../data/demo-groups.js";

const result = await syncSeedData(restaurants, demoGroups);
console.log(`Đã upsert ${result.restaurants} quán, ${result.reviews} đánh giá mẫu (bỏ qua nếu đã có), ${result.groups} nhóm demo.`);
