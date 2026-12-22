// Kiểm thử luồng demo cốt lõi: gợi ý kịp giờ (số phút dư, lý do, nhãn), độ đông,
// nhóm có khung giờ + hạn bình chọn, khách vào phòng bằng tên, quyền chốt quán.
import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";

const seed = structuredClone(restaurants);
seed.find((s) => s.id === "hoa-qua-dam-ngo-36").crowdSource = null;
const state = { restaurants: seed, groups: [], users: [], sessions: [], resetTokens: [] };
const server = createServer(state, { persist: false, enforceAuth: true });
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

async function req(path, { method = "GET", body, cookie } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (cookie) headers.Cookie = cookie;
  const res = await fetch(base + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data, setCookie: res.headers.get("set-cookie") };
}

try {
  // 1. Danh sách quán: số phút dư, lý do gợi ý, nhãn top 3, độ đông ước tính / chưa rõ
  const now = new Date("2026-12-10T12:10:00");
  const next = new Date("2026-12-10T13:20:00");
  const list = await req(`/api/restaurants?building=D9&now=${encodeURIComponent(now.toISOString())}&at=${encodeURIComponent(now.toISOString())}&nextClassAt=${encodeURIComponent(next.toISOString())}&maxDistanceM=5000&maxPrice=120000`);
  assert(list.status === 200 && list.data.safe, "API trả về khối safe");
  const shops = list.data.restaurants;
  assert(shops.length > 0, "Có quán kịp giờ");
  for (const s of shops) {
    assert(Number.isInteger(s.spareMinutes) && s.spareMinutes >= 0, `Quán kịp giờ phải có số phút dư >= 0: ${s.id}`);
    assert(s.spareMinutes === list.data.safe.safeMinutes - s.totalMinutes, `Số phút dư = thời gian an toàn - tổng thời gian: ${s.id}`);
    assert(Array.isArray(s.reasons) && s.reasons.length <= 3, `Có tối đa 3 lý do gợi ý: ${s.id}`);
  }
  assert(shops.filter((s) => s.best).length === Math.min(3, shops.length), "Đúng 3 quán được gắn nhãn gợi ý tốt nhất");
  assert(shops.some((s) => s.crowd?.estimated && s.crowd.basis), "Độ đông ước tính phải ghi rõ cơ sở ước tính");
  const noData = shops.find((s) => s.id === "hoa-qua-dam-ngo-36");
  assert(noData && noData.crowd === null, "Quán không có nguồn dữ liệu trả crowd = null (Chưa rõ)");

  // 2. Trưởng nhóm đăng nhập, tạo phòng có khung giờ và hạn bình chọn
  const reg = await req("/api/auth/register", { method: "POST", body: { email: "host@hust.edu.vn", username: "host_b", password: "password123" } });
  const hostCookie = reg.setCookie.split(";")[0];
  const badTime = await req("/api/groups", { method: "POST", cookie: hostCookie, body: { name: "Sai giờ", lunchStart: "13:00", lunchEnd: "12:00" } });
  assert(badTime.status === 400, "Khung giờ kết thúc trước bắt đầu phải bị từ chối");
  const created = await req("/api/groups", {
    method: "POST",
    cookie: hostCookie,
    body: { name: "Trưa D9", lunchStart: "11:45", lunchEnd: "12:40", voteDeadline: new Date(Date.now() + 5 * 60000).toISOString(), buildingId: "D9" }
  });
  assert(created.status === 201, "Tạo phòng thành công");
  assert(created.data.lunchStart === "11:45" && created.data.lunchEnd === "12:40", "Lưu khung giờ ăn");
  const deadline = Date.parse(created.data.voteDeadline);
  assert(deadline > Date.now() + 4 * 60000 && deadline <= Date.now() + 5 * 60000, "Hạn bình chọn khoảng 5 phút");
  const code = created.data.code;

  // 3. Khách mở link, chỉ nhập tên là vào được (không cần đăng nhập)
  const guest = await req(`/api/groups/${code}/join`, { method: "POST", body: { displayName: "Phong" } });
  assert(guest.status === 201 && guest.data.member.name === "Phong", "Khách vào phòng bằng tên hiển thị");
  const rejoin = await req(`/api/groups/${code}/join`, { method: "POST", body: { displayName: "Phong", guestToken: guest.data.member.guestToken } });
  assert(rejoin.data.members.length === 2, "Khách vào lại không bị nhân đôi thành viên");

  // 4. Bình chọn: khách và trưởng nhóm
  const gv = await req(`/api/groups/${code}/votes`, { method: "POST", body: { guestToken: guest.data.member.guestToken, restaurantIds: ["banh-mi-vo-ong-vang-141"] } });
  assert(gv.status === 200, "Khách bình chọn được");
  const hv = await req(`/api/groups/${code}/votes`, { method: "POST", cookie: hostCookie, body: { restaurantIds: ["banh-mi-vo-ong-vang-141"] } });
  assert(hv.status === 200 && hv.data.tally[0].votes === 2, "Trưởng nhóm bình chọn, kiểm phiếu đúng");

  // 5. Chỉ trưởng nhóm (theo tài khoản) được chốt; giả mạo memberId của host bị chặn
  const spoof = await req(`/api/groups/${code}/confirm`, { method: "POST", body: { memberId: created.data.hostId } });
  assert(spoof.status === 403, "Không đăng nhập mà gửi memberId của trưởng nhóm thì không được chốt");
  const byGuest = await req(`/api/groups/${code}/confirm`, { method: "POST", body: { guestToken: guest.data.member.guestToken } });
  assert(byGuest.status === 403, "Khách không được chốt quán");

  // 6. Hết hạn bình chọn: khóa phiếu, trưởng nhóm vẫn chốt được
  state.groups.find((g) => g.code === code).voteDeadline = new Date(Date.now() - 1000).toISOString();
  const late = await req(`/api/groups/${code}/votes`, { method: "POST", body: { guestToken: guest.data.member.guestToken, restaurantIds: ["nha-an-a15"] } });
  assert(late.status === 409, "Hết hạn thì không bình chọn thêm được");
  const confirmed = await req(`/api/groups/${code}/confirm`, { method: "POST", cookie: hostCookie, body: {} });
  assert(confirmed.status === 200 && confirmed.data.winner.id === "banh-mi-vo-ong-vang-141", "Trưởng nhóm chốt quán nhiều phiếu nhất");
  assert(confirmed.data.winner.mapsUrl.includes("google.com/maps"), "Quán đã chốt có link chỉ đường");

  console.log("Core demo flow ok");
} finally {
  server.close();
}
