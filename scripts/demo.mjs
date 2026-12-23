// Chuẩn bị demo (cần .env và migration_v6.sql):
//   npm run demo-setup   -> tạo tài khoản demo + chủ quán, gán quán, đặt một mật khẩu chung ghi vào demo-accounts.local.txt
//   npm run demo-status  -> chủ quán demo cập nhật tình hình (dữ liệu dàn dựng, hiển thị 60 phút)
import crypto from "node:crypto";
import fs from "node:fs";
import { connectSupabase } from "../data/supabase.js";
import { restaurants } from "../data/restaurants.js";

const ACCOUNT_FILE = "demo-accounts.local.txt";
const STUDENT = { username: "demominh", displayName: "Minh", color: "#059669" };
const OWNERS = [
  { username: "chunhaan", displayName: "Chủ nhà ăn", shops: ["nha-an-a15", "nha-an-sv-quoc-te", "cang-tin-b5-9"] },
  { username: "chubanhmi", displayName: "Chủ quán bánh mì", shops: ["banh-mi-vo-ong-vang-141", "banh-mi-vo-ong-vang-tqb", "ong-gia-bach-khoa", "banh-mi-dung-hanh"] },
  { username: "chubun", displayName: "Chủ quán bún", shops: ["bun-oc-chuoi-dau", "bun-oc-tqb", "bun-rieu-huyen-anh", "quan-thi-met"] },
  { username: "chugaran", displayName: "Chủ quán gà rán", shops: ["lotteria-bach-khoa", "popeyes-le-thanh-nghi", "kfc-tran-dai-nghia"] },
  { username: "chuanvat", displayName: "Chủ quán ăn vặt", shops: ["hai-quay", "youone-hotdog", "hoa-qua-dam-ngo-36", "maru-tran-dai-nghia"] }
];
// [mức, phút chờ, số chỗ trống]. Quán không có ở đây hiện "Chưa cập nhật".
const STATUS = {
  "nha-an-a15": ["Vắng", 2, 40],
  "nha-an-sv-quoc-te": ["Vừa", 6, 18],
  "cang-tin-b5-9": ["Vắng", 2, 25],
  "banh-mi-vo-ong-vang-141": ["Vắng", 2, 6],
  "banh-mi-vo-ong-vang-tqb": ["Vừa", 6, 4],
  "bun-oc-chuoi-dau": ["Đông", 12, 2],
  "bun-oc-tqb": ["Vừa", 6, 8],
  "quan-thi-met": ["Hết bàn", 25, 0],
  "lotteria-bach-khoa": ["Vừa", 6, 15],
  "popeyes-le-thanh-nghi": ["Vắng", 2, 22],
  "kfc-tran-dai-nghia": ["Đông", 12, 3],
  "hai-quay": ["Vắng", 2, 10],
  "youone-hotdog": ["Vừa", 6, 5],
  "maru-tran-dai-nghia": ["Đông", 12, 4]
};

const missing = [...OWNERS.flatMap((o) => o.shops), ...Object.keys(STATUS)].filter((id) => !restaurants.some((s) => s.id === id));
if (missing.length) throw new Error(`Không có mã quán: ${missing.join(", ")}`);
const mode = process.argv[2];
const db = await connectSupabase([]);

/** Một mật khẩu chung cho mọi tài khoản demo: DEMO_PASSWORD trong .env, hoặc cái đã ghi trong file, hoặc sinh mới. */
function sharedPassword() {
  if (process.env.DEMO_PASSWORD) return process.env.DEMO_PASSWORD;
  const saved = fs.existsSync(ACCOUNT_FILE) && fs.readFileSync(ACCOUNT_FILE, "utf8").match(/^Mật khẩu chung: (\S+)$/m);
  return saved ? saved[1] : `kipgio${crypto.randomInt(10000, 100000)}`;
}

async function ensureAccount({ username, displayName, color = "#b45309" }, password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = crypto.scryptSync(password, salt, 64).toString("hex");
  const email = `${username}@example.com`;
  const existing = await db.findUserByUsername(username);
  if (existing) {
    // Chỉ đổi mật khẩu tài khoản do chính lệnh này tạo, tránh đụng tài khoản thật trùng tên.
    if (existing.username !== username || existing.email !== email) throw new Error(`@${username} không phải tài khoản demo, không đổi mật khẩu.`);
    await db.updateUserPassword(existing.id, passwordHash, salt);
    return existing;
  }
  return db.createUser({
    id: `usr-${crypto.randomUUID()}`, email, username, display_name: displayName,
    password_hash: passwordHash, salt, avatar_color: color, email_verified: true, is_active: true
  });
}

if (mode === "setup") {
  const password = sharedPassword();
  if (password.length < 6) throw new Error("DEMO_PASSWORD cần tối thiểu 6 ký tự.");
  const accounts = [STUDENT, ...OWNERS];
  fs.writeFileSync(ACCOUNT_FILE, `Mật khẩu chung: ${password}\n\n${accounts.map((a) => `${a.username}\t${a.displayName}${a.shops ? `\t${a.shops.join(", ")}` : ""}`).join("\n")}\n`);
  for (const account of accounts) {
    const user = await ensureAccount(account, password);
    if (account.shops) await db.setOwnedRestaurants(user.id, account.shops);
    console.log(`@${user.username}${account.shops ? `: ${account.shops.length} quán` : " (sinh viên)"}`);
  }
  console.log(`Mật khẩu chung nằm trong ${ACCOUNT_FILE}`);
} else if (mode === "status") {
  let count = 0;
  for (const owner of OWNERS) {
    const user = await db.findUserByUsername(owner.username);
    if (!user) throw new Error(`Chưa có tài khoản ${owner.username}. Chạy npm run demo-setup trước.`);
    for (const id of owner.shops.filter((shopId) => STATUS[shopId])) {
      const [crowdLevel, waitMinutes, seats] = STATUS[id];
      await db.saveStatusUpdate(id, { id: `st-${crypto.randomUUID()}`, userId: user.id, userName: user.display_name, crowdLevel, waitMinutes, note: `${seats} chỗ`, createdAt: new Date().toISOString() });
      count++;
    }
  }
  const until = new Date(Date.now() + 60 * 60000).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  console.log(`Đã cập nhật ${count} quán, hiển thị đến khoảng ${until}.`);
} else {
  console.log("Cách dùng: npm run demo-setup | npm run demo-status");
}
