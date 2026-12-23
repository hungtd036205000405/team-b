// Kiểm thử logic gợi ý tốt nhất và bình chọn nhóm ở các tình huống dễ sai.
import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";

const state = { restaurants: structuredClone(restaurants), groups: [], users: [], sessions: [], resetTokens: [] };
const server = createServer(state, { persist: false, enforceAuth: true });
await new Promise((resolve) => server.listen(0, resolve));
const base = `http://127.0.0.1:${server.address().port}`;
const failures = [];
const check = (cond, msg) => { if (!cond) failures.push(msg); };
const req = async (path, body, cookie, method = "POST") => {
  const res = await fetch(base + path, body === undefined ? {} : {
    method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: JSON.stringify(body)
  });
  return { status: res.status, data: await res.json(), cookie: res.headers.get("set-cookie")?.split(";")[0] };
};
const inMinutes = (m) => new Date(Date.now() + m * 60000).toISOString();
const prefs = (extra = {}) => ({ building: "D9", nextClassAt: inMinutes(100), maxPrice: 120000, maxDistanceM: 2000, ...extra });

try {
  // 1. Quán "Gợi ý tốt nhất" phải đứng đầu danh sách, và danh sách cá nhân/nhóm dùng cùng quy tắc
  for (const gap of [35, 45, 60, 100, 170]) {
    const list = (await req(`/api/restaurants?building=D9&nextClassAt=${inMinutes(gap)}`)).data.restaurants;
    const best = list.filter((s) => s.best).length;
    check(list.slice(0, best).every((s) => s.best), `Nghỉ ${gap}p: quán gợi ý tốt nhất phải đứng đầu danh sách`);
    check(list.filter((s) => s.best).every((s) => s.fits), `Nghỉ ${gap}p: quán gợi ý phải kịp giờ`);
  }

  const host = await req("/api/auth/register", { username: "host_logic", email: "h@example.com", password: "password1" });
  const newGroup = async (extra = {}) => (await req("/api/groups", {
    name: "Nhóm thử", buildingId: "D9", preferences: prefs(), lunchEndAt: inMinutes(100), ...extra
  }, host.cookie)).data;

  // 2. Quán nhiều phiếu nhất không còn hợp (thành viên mới vào có ít thời gian): phải báo rõ, không âm thầm bỏ qua
  const g = await newGroup();
  const slow = g.recommendations.at(-1);
  await req(`/api/groups/${g.code}/votes`, { restaurantIds: [slow.id] }, host.cookie);
  const guest = (await req(`/api/groups/${g.code}/join`, { displayName: "Vội", preferences: prefs({ nextClassAt: inMinutes(32) }) })).data;
  const row = guest.tally.find((r) => r.restaurantId === slow.id);
  check(row.eligible === false, "Kết quả phiếu phải đánh dấu quán không còn hợp với cả nhóm");
  const stuck = await req(`/api/groups/${g.code}/confirm`, {}, host.cookie);
  check(stuck.status === 409 && /không còn/.test(stuck.data.error || ""), `Chốt phải nêu đúng lý do, đang trả: ${stuck.status} ${stuck.data.error}`);

  // 3. Rời phòng: không còn tính là thành viên, phiếu và điều kiện được gỡ
  const left = await req(`/api/groups/${g.code}/leave`, { guestToken: guest.member.guestToken });
  check(left.status === 200, "Rời phòng được");
  const after = (await req(`/api/groups/${g.code}`)).data;
  check(after.members.length === 1, "Người đã rời không còn trong danh sách thành viên");
  check(after.tally[0]?.eligible === true, "Điều kiện của người đã rời không còn giới hạn nhóm");
  const hostLeave = await req(`/api/groups/${g.code}/leave`, {}, host.cookie);
  check(hostLeave.status === 409, "Trưởng nhóm không thể bỏ phòng đang mở");
  const done = await req(`/api/groups/${g.code}/confirm`, {}, host.cookie);
  check(done.data.winner?.id === slow.id, "Chốt đúng quán nhiều phiếu nhất");

  // 4. Hòa phiếu: quán được chốt đúng là quán đứng đầu bảng kết quả
  const t = await newGroup();
  const friend = (await req(`/api/groups/${t.code}/join`, { displayName: "Bạn", preferences: prefs() })).data;
  await req(`/api/groups/${t.code}/votes`, { restaurantIds: [t.recommendations[4].id] }, host.cookie);
  const tied = (await req(`/api/groups/${t.code}/votes`, { guestToken: friend.member.guestToken, restaurantIds: [t.recommendations[1].id] })).data;
  const picked = (await req(`/api/groups/${t.code}/confirm`, {}, host.cookie)).data;
  check(tied.tally[0].votes === tied.tally[1].votes && picked.winner.id === tied.tally[0].restaurantId, "Hòa phiếu thì chốt quán đứng đầu bảng");

  // 5. Ăn xong: chỉ trưởng nhóm đóng được phòng đã chốt, mã mời hết hạn.
  const token = { guestToken: friend.member.guestToken };
  check((await req(`/api/groups/${t.code}/finish`, token)).status === 403, "Khách không được kết thúc phòng");
  const open = await newGroup();
  await req(`/api/groups/${open.code}/votes`, { restaurantIds: [open.recommendations[0].id] }, host.cookie);
  check((await req(`/api/groups/${open.code}/finish`, {}, host.cookie)).status === 409, "Không đóng phòng khi chưa chốt quán");
  check((await req(`/api/groups/${open.code}`)).data.votes.length === 1, "Phiếu của phòng đang mở còn nguyên");
  const finished = await req(`/api/groups/${t.code}/finish`, {}, host.cookie);
  check(finished.status === 200 && finished.data.status === "closed", "Ăn xong đóng phòng");
  check(Boolean(finished.data.closedAt), "Có thời điểm kết thúc");
  check((await req(`/api/groups/${t.code}`)).status === 410, "Phòng đã đóng không thể mở lại");
  check((await req(`/api/groups/${t.code}/join`, { displayName: "Khách mới" })).status === 410, "Link mời cũ hết hiệu lực");
  check((await req(`/api/groups/${t.code}/votes`, { ...token, restaurantIds: [] })).status === 410, "Không bình chọn phòng đã đóng");
  check((await req(`/api/groups/${t.code}/preferences`, { ...token, preferences: prefs() }, undefined, "PATCH")).status === 410, "Không cập nhật điều kiện phòng đã đóng");
  check((await req(`/api/groups/${t.code}/confirm`, {}, host.cookie)).status === 410, "Không chốt lại phòng đã đóng");
  check((await req(`/api/groups/${t.code}/finish`, {}, host.cookie)).data.closedAt === finished.data.closedAt, "Yêu cầu lặp lại vẫn chỉ đóng một lần");
  check((await req(`/api/groups/${t.code}/reset`, {}, host.cookie)).data.status === "closed", "API cũ cũng không mở lại phòng");
  const mineResponse = await fetch(base + "/api/groups/mine", { headers: { Cookie: host.cookie } });
  const mine = (await mineResponse.json()).groups;
  check(!mine.some(group => group.code === t.code) && mine.some(group => group.code === open.code), "Danh sách không có phòng đã đóng");
  const next = await newGroup();
  check(next.code !== t.code && next.status === "open", "Bữa ăn mới có phòng mới");

  // 6. Ảnh thực đơn: lưu qua database; trên Vercel không lưu được thì báo lỗi rõ, không ghi file
  const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1sAAAAASUVORK5CYII=";
  const saved = [];
  let broken = false;
  const cloud = createServer({ restaurants: structuredClone(restaurants), groups: [] }, { persist: false, persistence: {
    loadMenuPhotos: async (id) => saved.filter((x) => x.id === id).map((x) => x.entry),
    saveMenuPhoto: async (id, entry) => { if (broken) throw new Error("menu_photos missing"); saved.push({ id, entry }); }
  } });
  await new Promise((resolve) => cloud.listen(0, resolve));
  const cloudUrl = `http://127.0.0.1:${cloud.address().port}/api/restaurants/${restaurants[0].id}`;
  const upload = () => fetch(`${cloudUrl}/menu-photos`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ photo }) });
  try {
    check((await upload()).status === 201, "Lưu ảnh thực đơn qua database");
    check((await (await fetch(cloudUrl)).json()).restaurant.menuPhotos.some((x) => x.photo === photo), "Đọc lại ảnh từ database");
    broken = true;
    process.env.VERCEL = "1";
    check((await upload()).status === 503, "Vercel không lưu được ảnh thì trả lỗi rõ ràng");
  } finally {
    delete process.env.VERCEL;
    cloud.close();
  }

  if (failures.length) throw new Error("\n- " + failures.join("\n- "));
  console.log("Group & recommendation logic ok");
} finally {
  server.close();
}
