// Gán / thu hồi quyền chủ quán cho một tài khoản đã đăng ký (cần .env và migration_v6.sql).
// npm run set-owner                                  -> liệt kê mã quán
// npm run set-owner -- <tên đăng nhập> <mã quán...>  -> gán (thay danh sách cũ)
// npm run set-owner -- <tên đăng nhập> --none        -> thu hồi
import { connectSupabase } from "../data/supabase.js";
import { restaurants } from "../data/restaurants.js";

const [username, ...rest] = process.argv.slice(2);
const list = () => restaurants.map((shop) => `  ${shop.id}  ${shop.name}`).join("\n");

if (!username || !rest.length) {
  console.log(`Cách dùng: npm run set-owner -- <tên đăng nhập> <mã quán...> | --none\n\nMã quán:\n${list()}`);
} else {
  const ids = rest.includes("--none") ? [] : [...new Set(rest)];
  const unknown = ids.filter((id) => !restaurants.some((shop) => shop.id === id));
  try {
    if (unknown.length) throw new Error(`Không có mã quán: ${unknown.join(", ")}\n${list()}`);
    if (!/^[a-z0-9_]{3,24}$/i.test(username)) throw new Error("Tên đăng nhập không hợp lệ.");
    const db = await connectSupabase([]);
    const user = await db.findUserByUsername(username.toLowerCase().replaceAll("_", "\\_"));
    if (!user) throw new Error(`Chưa có tài khoản "${username}". Hãy đăng ký trên web trước.`);
    const saved = await db.setOwnedRestaurants(user.id, ids);
    console.log(saved.length ? `@${user.username} là chủ quán: ${saved.join(", ")}` : `Đã thu hồi quyền chủ quán của @${user.username}.`);
  } catch (err) {
    console.error(err.message.includes("owned_restaurant_ids") ? "Database chưa chạy supabase/migration_v6.sql." : err.message);
    process.exitCode = 1;
  }
}
