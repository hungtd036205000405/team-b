import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";

const seed = structuredClone(restaurants);
// Giả lập một quán chưa có nguồn dữ liệu độ đông
seed.find((s) => s.id === "hoa-qua-dam-ngo-36").crowdSource = null;
const server = createServer({ restaurants: seed, groups: [] }, { persist: false });
await new Promise((resolve) => server.listen(0, resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

async function api(path, options = {}) {
  const response = await fetch(base + path, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(`${response.status} ${path}: ${body.error || "fail"}`);
    error.status = response.status;
    throw error;
  }
  return body;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

const now = new Date("2026-12-10T11:00:00");
const soon = new Date("2026-12-10T11:45:00");
const shortList = await api(`/api/restaurants?building=D9&nextClassAt=${encodeURIComponent(soon.toISOString())}&now=${encodeURIComponent(now.toISOString())}&maxPrice=120000&maxDistanceM=2000&minRating=0&maxTotalMinutes=180&sort=score&at=${encodeURIComponent(now.toISOString())}`);
assert(shortList.restaurants.some((shop) => shop.id === "banh-mi-vo-ong-vang-141"), "Bánh mì Vợ Ong Vàng gần D9 phải còn trong khung 45 phút");
assert(shortList.restaurants.every((shop) => shop.id !== "lau-phan-tqb"), "Lẩu Phan phải bị loại vì không kịp");
assert(shortList.restaurants.every((shop) => shop.fits), "API chỉ trả quán kịp giờ");
assert(shortList.restaurants.filter((shop) => shop.best).length <= 3, "Tối đa 3 nhãn gợi ý tốt nhất");
assert(shortList.restaurants.some((shop) => shop.crowd?.level === "Ít"), "11:00 phải là mức Ít");

const lunch = new Date("2026-12-10T12:10:00");
const noon = await api(`/api/restaurants?building=D9&nextClassAt=${encodeURIComponent(new Date("2026-12-10T14:00:00").toISOString())}&now=${encodeURIComponent(lunch.toISOString())}&maxPrice=120000&maxDistanceM=5000&at=${encodeURIComponent(lunch.toISOString())}`);
const comRang = noon.restaurants.find((shop) => shop.id === "hoa-qua-dam-ngo-36");
const bunCha = noon.restaurants.find((shop) => shop.id === "nha-an-a15");
assert(comRang && comRang.crowd === null, "Quán không có nguồn phải trả chưa có dữ liệu");
assert(bunCha?.crowd?.level === "Đông", "Khung 12:10 phải là Đông");

const priced = await api(`/api/restaurants?building=C1&nextClassAt=${encodeURIComponent(new Date("2026-12-10T13:30:00").toISOString())}&now=${encodeURIComponent(now.toISOString())}&maxPrice=30000&maxDistanceM=2000&minRating=4&sort=price`);
assert(priced.restaurants.every((shop) => shop.avgPrice <= 30000 && shop.rating >= 4), "Lọc giá và sao");
const prices = priced.restaurants.map((shop) => shop.avgPrice);
assert(prices.every((price, index) => index === 0 || prices[index - 1] <= price), "Sắp xếp theo giá tăng dần");

const detail = await api(`/api/restaurants/com-tho-bach-khoa?building=TV&nextClassAt=${encodeURIComponent(new Date("2026-12-10T13:00:00").toISOString())}&now=${encodeURIComponent(now.toISOString())}`);
assert(detail.restaurant.menu.every((item) => Number.isInteger(item.price) && item.image.startsWith("https://")), "Menu có giá và ảnh");
const before = detail.restaurant.reviewCount;
await api("/api/restaurants/com-tho-bach-khoa/reviews", {
  method: "POST",
  body: { author: "Team B", stars: 5, speed: 5, hygiene: 4, text: "Ra bát nhanh, bàn sạch." }
});
const after = await api(`/api/restaurants/com-tho-bach-khoa?building=TV&nextClassAt=${encodeURIComponent(new Date("2026-12-10T13:00:00").toISOString())}&now=${encodeURIComponent(now.toISOString())}`);
assert(after.restaurant.reviewCount === before + 1, "Đánh giá mới được lưu");
assert(after.restaurant.reviews[0].author === "Team B", "Nhận xét mới đứng đầu");

const created = await api("/api/groups", {
  method: "POST",
  body: { name: "Trưa D9", hostName: "Hưng", lunchStart: "11:30", lunchEnd: "13:00", buildingId: "D9" }
});
const joined = await api(`/api/groups/${created.code}/join`, { method: "POST", body: { displayName: "Phong" } });
assert(joined.members.length === 2, "Mời bằng mã và vào bằng tên");
await api(`/api/groups/${created.code}/votes`, { method: "POST", body: { memberId: created.member.id, restaurantIds: ["nha-an-a15", "banh-mi-vo-ong-vang-141"] } });
await api(`/api/groups/${created.code}/votes`, { method: "POST", body: { memberId: joined.member.id, restaurantIds: ["com-tho-bach-khoa"] } });
const tied = await api(`/api/groups/${created.code}/votes`, { method: "POST", body: { memberId: joined.member.id, restaurantIds: ["bun-oc-chuoi-dau"] } });
const top = tied.tally[0];
const second = tied.tally[1];
assert(top.votes === second.votes, "Hai quán hòa phiếu để kiểm tra xử lý hòa");
assert(top.walkMinutes <= second.walkMinutes, "Hòa phiếu thì ưu tiên quán gần hơn");
let denied = false;
try {
  await api(`/api/groups/${created.code}/confirm`, { method: "POST", body: { memberId: joined.member.id } });
} catch (error) {
  denied = error.status === 403;
}
assert(denied, "Người không phải trưởng nhóm không được chốt");
const confirmed = await api(`/api/groups/${created.code}/confirm`, { method: "POST", body: { memberId: created.member.id } });
assert(confirmed.status === "confirmed" && confirmed.winner.mapsUrl.includes("google.com/maps"), "Trưởng nhóm chốt được quán và có chỉ đường");

server.close();
console.log("Phase 2 flow ok");
