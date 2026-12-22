import { createServer } from "../server.js";
import { restaurants } from "../data/restaurants.js";

const state = { restaurants: structuredClone(restaurants), groups: [], users: [], sessions: [], resetTokens: [] };
let sentReset = null;
const server = createServer(state, { persist: false, enforceAuth: true, sendResetEmail: async (email, token) => { sentReset = { email, token }; } });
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
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, data, setCookie };
}

try {
  // 1. Unauthenticated protected route -> 401
  const unauthGroup = await req("/api/groups", { method: "POST", body: { name: "Test" } });
  assert(unauthGroup.status === 401, "Tạo nhóm khi chưa đăng nhập phải trả 401");

  // 2. Register with email + username + password -> 201 + HttpOnly cookie
  const reg = await req("/api/auth/register", {
    method: "POST",
    body: { email: "minh@hust.edu.vn", username: "Minh_HUST", password: "password123" }
  });
  assert(reg.status === 201 && reg.data.user.username === "minh_hust", "Đăng ký thành công và chuẩn hóa username");
  assert(reg.setCookie && reg.setCookie.includes("HttpOnly"), "Phải set cookie HttpOnly");
  const cookie = reg.setCookie.split(";")[0];

  // 3. Duplicate username (case-insensitive) -> 409
  const dupUser = await req("/api/auth/register", {
    method: "POST",
    body: { email: "other@hust.edu.vn", username: "minh_hust", password: "password123" }
  });
  assert(dupUser.status === 409, "Trùng username phải trả 409");

  // 4. Duplicate email -> 409
  const dupEmail = await req("/api/auth/register", {
    method: "POST",
    body: { email: "MINH@hust.edu.vn", username: "minh2", password: "password123" }
  });
  assert(dupEmail.status === 409, "Trùng email phải trả 409");

  // 5. Session restore via /api/auth/me
  const me = await req("/api/auth/me", { cookie });
  assert(me.status === 200 && me.data.user?.username === "minh_hust", "Khôi phục session thành công");

  // 6. Login using email instead of username -> 400
  const emailLogin = await req("/api/auth/login", {
    method: "POST",
    body: { username: "minh@hust.edu.vn", password: "password123" }
  });
  assert(emailLogin.status === 400, "Không cho phép dùng email thay username khi đăng nhập");

  // 7. Wrong password -> 401
  const wrongPw = await req("/api/auth/login", {
    method: "POST",
    body: { username: "minh_hust", password: "wrong" }
  });
  assert(wrongPw.status === 401, "Sai mật khẩu phải trả 401");

  // 8. Valid login with username + password -> 200
  const login = await req("/api/auth/login", {
    method: "POST",
    body: { username: "minh_hust", password: "password123" }
  });
  assert(login.status === 200 && login.data.user.username === "minh_hust", "Đăng nhập thành công");
  const loginCookie = login.setCookie.split(";")[0];

  // 9. Protected route succeeds when authenticated
  const createdGroup = await req("/api/groups", {
    method: "POST",
    cookie: loginCookie,
    body: { name: "Ăn trưa C1" }
  });
  assert(createdGroup.status === 201 && createdGroup.data.code, "Tạo nhóm thành công khi đã đăng nhập");

  // 10. Logout invalidates session
  const out = await req("/api/auth/logout", { method: "POST", cookie: loginCookie });
  assert(out.status === 200, "Đăng xuất thành công");
  const meAfterOut = await req("/api/auth/me", { cookie: loginCookie });
  assert(meAfterOut.data.user === null, "Session phải bị thu hồi sau khi đăng xuất");

  const profile = await req("/api/auth/profile", { method: "PATCH", cookie, body: { displayName: "Minh mới", avatarColor: "#123456" } });
  assert(profile.status === 200 && profile.data.user.displayName === "Minh mới", "Cập nhật hồ sơ");
  const forgot = await req("/api/auth/forgot-password", { method: "POST", body: { email: "minh@hust.edu.vn" } });
  assert(forgot.status === 200 && sentReset?.email === "minh@hust.edu.vn", "Gửi email qua transport");
  const reset = await req("/api/auth/reset-password", { method: "POST", body: { token: sentReset.token, newPassword: "changed123" } });
  assert(reset.status === 200, "Đổi mật khẩu");
  const reuse = await req("/api/auth/reset-password", { method: "POST", body: { token: sentReset.token, newPassword: "changed456" } });
  assert(reuse.status === 400, "Token chỉ dùng một lần");
  const oldSession = await req("/api/auth/me", { cookie });
  assert(oldSession.data.user === null, "Thu hồi phiên cũ");
  const newLogin = await req("/api/auth/login", { method: "POST", body: { username: "minh_hust", password: "changed123" } });
  assert(newLogin.status === 200, "Đăng nhập bằng mật khẩu mới");
  console.log("Auth, session, profile & password reset flow ok");
} finally {
  server.close();
}
