import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { restaurants as seedRestaurants } from "./data/restaurants.js";
import { demoGroups } from "./data/demo-groups.js";
import { connectSupabase, hasSupabaseConfig } from "./data/supabase.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(__dirname, "public");
const STORE_PATH = path.join(__dirname, "data", "store.json");

export const BUILDINGS = [
  { id: "D9", name: "Nhà D9", lat: 21.00405, lng: 105.84305 },
  { id: "D8", name: "Nhà D8", lat: 21.0047, lng: 105.8444 },
  { id: "C1", name: "Nhà C1", lat: 21.00585, lng: 105.84605 },
  { id: "C3", name: "Nhà C3", lat: 21.0064, lng: 105.8447 },
  { id: "TV", name: "Thư viện Tạ Quang Bửu", lat: 21.0052, lng: 105.8454 },
  { id: "CONG", name: "Cổng Đại Cồ Việt", lat: 21.00735, lng: 105.8427 }
];

const BUFFER_MINUTES = 8;
const WALK_METERS_PER_MINUTE = 70;

function cloneSeed() {
  return structuredClone(seedRestaurants);
}

function loadStore() {
  const restaurants = cloneSeed();
  let groups = [];
  if (fs.existsSync(STORE_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
      const extra = saved.reviews || {};
      for (const shop of restaurants) {
        if (Array.isArray(extra[shop.id])) shop.reviews = extra[shop.id];
      }
      if (Array.isArray(saved.groups)) groups = saved.groups;
    } catch {
      groups = [];
    }
  }
  return { restaurants, groups };
}

function persist(state, storePath = STORE_PATH) {
  if (!storePath) return;
  const reviews = {};
  for (const shop of state.restaurants) reviews[shop.id] = shop.reviews;
  fs.writeFileSync(storePath, JSON.stringify({ reviews, groups: state.groups }, null, 2));
}

function validateSeed(list) {
  const ids = new Set();
  for (const shop of list) {
    if (ids.has(shop.id)) throw new Error(`Trùng id quán: ${shop.id}`);
    ids.add(shop.id);
    if (!Number.isInteger(shop.avgPrice) || shop.avgPrice <= 0) {
      throw new Error(`Giá quán không hợp lệ: ${shop.id}`);
    }
    if (!/^https:\/\/.+/i.test(shop.image)) throw new Error(`Ảnh quán không hợp lệ: ${shop.id}`);
    if (!Array.isArray(shop.menu) || shop.menu.length === 0) throw new Error(`Thiếu thực đơn: ${shop.id}`);
    for (const item of shop.menu) {
      if (!Number.isInteger(item.price) || item.price <= 0) throw new Error(`Giá món không hợp lệ: ${shop.id}/${item.id}`);
      if (!/^https:\/\/.+/i.test(item.image)) throw new Error(`Ảnh món không hợp lệ: ${shop.id}/${item.id}`);
    }
    for (const review of shop.reviews) {
      if (!review.createdAt || Number.isNaN(Date.parse(review.createdAt))) {
        throw new Error(`Ngày đánh giá không hợp lệ: ${shop.id}`);
      }
    }
  }
}

export function haversineMeters(a, b) {
  const R = 6371000;
  const p = Math.PI / 180;
  const dLat = (b.lat - a.lat) * p;
  const dLng = (b.lng - a.lng) * p;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a.lat * p) * Math.cos(b.lat * p) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

export function walkMinutes(meters) {
  return Math.max(3, Math.round(meters / WALK_METERS_PER_MINUTE));
}

/** Độ đông theo khung giờ trưa. Không có nguồn thì trả null. */
export function crowdAt(shop, when) {
  if (!shop.crowdSource) return null;
  const date = when instanceof Date ? when : new Date(when);
  const hour = date.getHours() + date.getMinutes() / 60;
  let level;
  let waitMinutes;
  if (hour >= 11.5 && hour < 13) {
    level = "Đông";
    waitMinutes = 8 + (shop.serviceMinutes % 5) + 6;
  } else if (hour >= 13 && hour < 14) {
    level = "Trung bình";
    waitMinutes = 6 + (shop.serviceMinutes % 3);
  } else if (hour >= 11 && hour < 11.5) {
    level = "Ít";
    waitMinutes = 4;
  } else {
    level = "Ít";
    waitMinutes = 3;
  }
  return {
    level,
    waitMinutes,
    reliable: true,
    updatedAt: date.toISOString()
  };
}

function ratingOf(shop) {
  if (!shop.reviews.length) return 0;
  const sum = shop.reviews.reduce((acc, review) => acc + review.stars, 0);
  return Math.round((sum / shop.reviews.length) * 10) / 10;
}

function speedHygiene(shop) {
  if (!shop.reviews.length) return { speed: null, hygiene: null };
  const speed = shop.reviews.reduce((acc, review) => acc + review.speed, 0) / shop.reviews.length;
  const hygiene = shop.reviews.reduce((acc, review) => acc + review.hygiene, 0) / shop.reviews.length;
  return {
    speed: Math.round(speed * 10) / 10,
    hygiene: Math.round(hygiene * 10) / 10
  };
}

export function safeWindow(nextClassAt, now = new Date()) {
  const target = new Date(nextClassAt);
  if (Number.isNaN(target.getTime())) {
    const error = new Error("Giờ vào lớp không hợp lệ");
    error.status = 400;
    throw error;
  }
  const minutesUntilClass = Math.floor((target.getTime() - now.getTime()) / 60000);
  const safeMinutes = Math.max(0, minutesUntilClass - BUFFER_MINUTES);
  return {
    now: now.toISOString(),
    nextClassAt: target.toISOString(),
    minutesUntilClass,
    bufferMinutes: BUFFER_MINUTES,
    safeMinutes,
    returnBy: target.toISOString()
  };
}

function scoreOf({ walk, wait, shop, maxPrice }) {
  const proximity = 1 - Math.min(walk, 30) / 30;
  const speed = 1 - Math.min(shop.serviceMinutes + wait, 40) / 40;
  const budget = shop.avgPrice <= maxPrice ? 1 - shop.avgPrice / Math.max(maxPrice, 1) : 0;
  const rating = ratingOf(shop) / 5;
  return Math.round((0.35 * proximity + 0.25 * speed + 0.2 * budget + 0.2 * rating) * 1000) / 1000;
}

export function buildRestaurantView(shop, building, windowInfo, filters, when) {
  const meters = Math.round(haversineMeters(building, shop));
  const walk = walkMinutes(meters);
  const crowd = crowdAt(shop, when);
  const wait = crowd ? crowd.waitMinutes : 8;
  const totalMinutes = walk + wait + shop.eatMinutes + walk;
  const fitsTime = windowInfo.safeMinutes > 0 && totalMinutes <= windowInfo.safeMinutes && totalMinutes <= filters.maxTotalMinutes;
  const margin = windowInfo.safeMinutes - totalMinutes;
  const back = new Date(new Date(windowInfo.now).getTime() + totalMinutes * 60000);
  const aspects = speedHygiene(shop);
  return {
    id: shop.id,
    name: shop.name,
    category: shop.category,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    image: shop.image,
    avgPrice: shop.avgPrice,
    rating: ratingOf(shop),
    reviewCount: shop.reviews.length,
    speed: aspects.speed,
    hygiene: aspects.hygiene,
    distanceMeters: meters,
    walkMinutes: walk,
    eatMinutes: shop.eatMinutes,
    serviceMinutes: shop.serviceMinutes,
    waitMinutes: crowd ? crowd.waitMinutes : null,
    waitEstimateMinutes: wait,
    totalMinutes,
    fits: fitsTime,
    safety: fitsTime ? (margin >= 12 ? "safe" : "tight") : "late",
    backBy: back.toISOString(),
    crowd,
    score: 0,
    best: false,
    mapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${building.lat},${building.lng}&destination=${shop.lat},${shop.lng}`
  };
}

export function queryRestaurants(state, params, now = new Date()) {
  const building = BUILDINGS.find((item) => item.id === params.building) || BUILDINGS[0];
  const windowInfo = safeWindow(params.nextClassAt, now);
  const filters = {
    maxDistanceM: numberOr(params.maxDistanceM, 2000),
    maxPrice: numberOr(params.maxPrice, 120000),
    minRating: numberOr(params.minRating, 0),
    maxTotalMinutes: numberOr(params.maxTotalMinutes, 180)
  };
  const when = params.at ? new Date(params.at) : now;
  let excludedByTime = 0;
  let excludedByFilter = 0;
  const views = [];
  for (const shop of state.restaurants) {
    const view = buildRestaurantView(shop, building, windowInfo, filters, when);
    view.score = scoreOf({ walk: view.walkMinutes, wait: view.waitEstimateMinutes, shop, maxPrice: filters.maxPrice });
    const distanceOk = view.distanceMeters <= filters.maxDistanceM;
    const priceOk = view.avgPrice <= filters.maxPrice;
    const ratingOk = view.rating >= filters.minRating;
    if (!distanceOk || !priceOk || !ratingOk) {
      excludedByFilter += 1;
      continue;
    }
    if (!view.fits) {
      excludedByTime += 1;
      continue;
    }
    views.push(view);
  }
  const ranked = [...views].sort((a, b) => b.score - a.score || a.walkMinutes - b.walkMinutes);
  ranked.slice(0, 3).forEach((view) => {
    view.best = true;
  });
  const sort = params.sort || "score";
  views.sort((a, b) => compareSort(a, b, sort));
  return {
    building,
    safe: { ...windowInfo, building },
    filters,
    excludedByTime,
    excludedByFilter,
    restaurants: views
  };
}

function compareSort(a, b, sort) {
  if (sort === "distance") return a.distanceMeters - b.distanceMeters || b.score - a.score;
  if (sort === "price") return a.avgPrice - b.avgPrice || b.score - a.score;
  if (sort === "rating") return b.rating - a.rating || b.score - a.score;
  return b.score - a.score || a.walkMinutes - b.walkMinutes;
}

function numberOr(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function publicShop(shop, building, windowInfo, when) {
  const filters = { maxDistanceM: 99999, maxPrice: 99999999, minRating: 0, maxTotalMinutes: 9999 };
  const view = buildRestaurantView(shop, building, windowInfo, filters, when);
  view.score = scoreOf({
    walk: view.walkMinutes,
    wait: view.waitEstimateMinutes,
    shop,
    maxPrice: Math.max(shop.avgPrice, 1)
  });
  const reviews = [...shop.reviews].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return { ...view, menu: shop.menu, reviews };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch (error) {
        reject(Object.assign(new Error("JSON không hợp lệ"), { status: 400 }));
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, body) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(payload),
    "Cache-Control": "no-store"
  });
  res.end(payload);
}

function notFound(res) {
  send(res, 404, { error: "Không tìm thấy" });
}

function idOf(prefix) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

export function tallyVotes(group, restaurantSource, building) {
  const counts = new Map();
  for (const vote of group.votes) {
    for (const restaurantId of vote.restaurantIds) {
      counts.set(restaurantId, (counts.get(restaurantId) || 0) + 1);
    }
  }
  const rows = [...counts.entries()].map(([restaurantId, votes]) => {
    const shop = restaurantSource.find((item) => item.id === restaurantId);
    const distanceMeters = shop ? Math.round(haversineMeters(building, shop)) : 99999;
    const walk = shop ? walkMinutes(distanceMeters) : 999;
    return {
      restaurantId,
      name: shop?.name || restaurantId,
      votes,
      walkMinutes: walk,
      serviceMinutes: shop?.serviceMinutes ?? 999
    };
  });
  rows.sort((a, b) => b.votes - a.votes || a.walkMinutes - b.walkMinutes || a.serviceMinutes - b.serviceMinutes);
  return rows;
}

export function pickWinner(group, restaurantSource, building) {
  const rows = tallyVotes(group, restaurantSource, building);
  return rows[0] || null;
}

function groupPayload(state, group) {
  const building = BUILDINGS.find((item) => item.id === group.buildingId) || BUILDINGS[0];
  const tally = tallyVotes(group, state.restaurants, building);
  const winner = group.winnerId
    ? state.restaurants.find((item) => item.id === group.winnerId) || null
    : null;
  return {
    code: group.code,
    name: group.name,
    lunchStart: group.lunchStart,
    lunchEnd: group.lunchEnd,
    buildingId: group.buildingId,
    hostId: group.hostId,
    status: group.status,
    members: group.members,
    votes: group.votes,
    tally,
    winner: winner
      ? {
          id: winner.id,
          name: winner.name,
          address: winner.address,
          mapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${building.lat},${building.lng}&destination=${winner.lat},${winner.lng}`
        }
      : null
  };
}

const streams = new Map();

function publish(code, payload) {
  const set = streams.get(code);
  if (!set) return;
  const chunk = `event: group\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const res of set) res.write(chunk);
}

function serveStatic(req, res, url) {
  const requested = url.pathname === "/" ? "/index.html" : url.pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, requested));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end();
    return;
  }
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    const index = path.join(PUBLIC_DIR, "index.html");
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    fs.createReadStream(index).pipe(res);
    return;
  }
  const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
  res.writeHead(200, { "Content-Type": types[path.extname(filePath)] || "application/octet-stream" });
  fs.createReadStream(filePath).pipe(res);
}

export function createServer(state = loadStore(), options = {}) {
  const storePath = options.persist === false ? null : STORE_PATH;
  const persistence = options.persistence || null;
  validateSeed(state.restaurants);
  async function saveReview(restaurantId, review) {
    if (persistence) return persistence.saveReview(restaurantId, review);
    persist(state, storePath);
  }
  async function saveGroup(group) {
    if (persistence) return persistence.saveGroup(group);
    persist(state, storePath);
  }
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    try {
      if (url.pathname === "/api/health") return send(res, 200, { ok: true });
      if (url.pathname === "/api/buildings" && req.method === "GET") return send(res, 200, { buildings: BUILDINGS });
      if (url.pathname === "/api/safe-window" && req.method === "GET") {
        const building = BUILDINGS.find((item) => item.id === url.searchParams.get("building")) || BUILDINGS[0];
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        const windowInfo = safeWindow(url.searchParams.get("nextClassAt"), now);
        return send(res, 200, { ...windowInfo, building });
      }
      if (url.pathname === "/api/restaurants" && req.method === "GET") {
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        return send(res, 200, queryRestaurants(state, Object.fromEntries(url.searchParams), now));
      }
      const detailMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)$/);
      if (detailMatch && req.method === "GET") {
        const shop = state.restaurants.find((item) => item.id === detailMatch[1]);
        if (!shop) return notFound(res);
        const building = BUILDINGS.find((item) => item.id === url.searchParams.get("building")) || BUILDINGS[0];
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        const windowInfo = safeWindow(url.searchParams.get("nextClassAt"), now);
        const when = url.searchParams.get("at") ? new Date(url.searchParams.get("at")) : now;
        return send(res, 200, { building, safe: windowInfo, restaurant: publicShop(shop, building, windowInfo, when) });
      }
      const reviewMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)\/reviews$/);
      if (reviewMatch && req.method === "POST") {
        const shop = state.restaurants.find((item) => item.id === reviewMatch[1]);
        if (!shop) return notFound(res);
        const body = await readBody(req);
        const author = String(body.author || "").trim();
        const text = String(body.text || "").trim();
        const stars = Number(body.stars);
        const speed = Number(body.speed);
        const hygiene = Number(body.hygiene);
        if (author.length < 2 || text.length < 5) return send(res, 400, { error: "Cần tên và nhận xét ngắn." });
        for (const value of [stars, speed, hygiene]) {
          if (!Number.isInteger(value) || value < 1 || value > 5) return send(res, 400, { error: "Điểm phải từ 1 đến 5." });
        }
        const review = {
          id: idOf("rv"),
          author,
          stars,
          speed,
          hygiene,
          text,
          createdAt: new Date().toISOString()
        };
        shop.reviews.push(review);
        await saveReview(shop.id, review);
        return send(res, 201, { review });
      }
      if (url.pathname === "/api/groups" && req.method === "POST") {
        const body = await readBody(req);
        const name = String(body.name || "").trim();
        const hostName = String(body.hostName || "").trim();
        if (name.length < 2 || hostName.length < 2) return send(res, 400, { error: "Cần tên nhóm và tên hiển thị." });
        const host = { id: idOf("mb"), name: hostName };
        const group = {
          code: idOf("nhom").slice(-6),
          name,
          lunchStart: String(body.lunchStart || "11:30"),
          lunchEnd: String(body.lunchEnd || "13:00"),
          buildingId: BUILDINGS.some((item) => item.id === body.buildingId) ? body.buildingId : "D9",
          hostId: host.id,
          status: "open",
          members: [host],
          votes: [],
          winnerId: null
        };
        state.groups.push(group);
        await saveGroup(group);
        const payload = groupPayload(state, group);
        return send(res, 201, { ...payload, member: host });
      }
      if (url.pathname === "/api/groups/demo" && req.method === "GET") {
        const groups = state.groups
          .filter((group) => group.isDemo)
          .map((group) => groupPayload(state, group));
        return send(res, 200, { groups });
      }
      const groupMatch = url.pathname.match(/^\/api\/groups\/([^/]+)$/);
      if (groupMatch && req.method === "GET") {
        const group = state.groups.find((item) => item.code === groupMatch[1]);
        if (!group) return notFound(res);
        return send(res, 200, groupPayload(state, group));
      }
      const joinMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/join$/);
      if (joinMatch && req.method === "POST") {
        const group = state.groups.find((item) => item.code === joinMatch[1]);
        if (!group) return notFound(res);
        const body = await readBody(req);
        const displayName = String(body.displayName || "").trim();
        if (displayName.length < 2) return send(res, 400, { error: "Nhập tên hiển thị để vào phòng." });
        const member = { id: idOf("mb"), name: displayName };
        group.members.push(member);
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 201, { ...payload, member });
      }
      const voteMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/votes$/);
      if (voteMatch && req.method === "POST") {
        const group = state.groups.find((item) => item.code === voteMatch[1]);
        if (!group) return notFound(res);
        if (group.status === "confirmed") return send(res, 409, { error: "Nhóm đã chốt quán." });
        const body = await readBody(req);
        const memberId = String(body.memberId || "");
        if (!group.members.some((member) => member.id === memberId)) return send(res, 403, { error: "Bạn chưa ở trong phòng." });
        const restaurantIds = [...new Set((body.restaurantIds || []).map(String))].filter((id) =>
          state.restaurants.some((shop) => shop.id === id)
        );
        if (!restaurantIds.length) return send(res, 400, { error: "Chọn ít nhất một quán." });
        group.votes = group.votes.filter((vote) => vote.memberId !== memberId);
        group.votes.push({ memberId, restaurantIds, at: new Date().toISOString() });
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 200, payload);
      }
      const confirmMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/confirm$/);
      if (confirmMatch && req.method === "POST") {
        const group = state.groups.find((item) => item.code === confirmMatch[1]);
        if (!group) return notFound(res);
        const body = await readBody(req);
        if (body.memberId !== group.hostId) return send(res, 403, { error: "Chỉ trưởng nhóm được chốt quán." });
        const building = BUILDINGS.find((item) => item.id === group.buildingId) || BUILDINGS[0];
        const winner = pickWinner(group, state.restaurants, building);
        if (!winner) return send(res, 400, { error: "Chưa có phiếu để chốt." });
        group.status = "confirmed";
        group.winnerId = winner.restaurantId;
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 200, payload);
      }
      const streamMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/stream$/);
      if (streamMatch && req.method === "GET") {
        const group = state.groups.find((item) => item.code === streamMatch[1]);
        if (!group) return notFound(res);
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive"
        });
        if (!streams.has(group.code)) streams.set(group.code, new Set());
        streams.get(group.code).add(res);
        res.write(`event: group\ndata: ${JSON.stringify(groupPayload(state, group))}\n\n`);
        req.on("close", () => streams.get(group.code)?.delete(res));
        return;
      }
      if (url.pathname.startsWith("/api/")) return notFound(res);
      return serveStatic(req, res, url);
    } catch (error) {
      send(res, error.status || 500, { error: error.message || "Lỗi máy chủ" });
    }
  });
  return server;
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isDirectRun) {
  (async () => {
    let state;
    let persistence = null;
    if (hasSupabaseConfig()) {
      const connected = await connectSupabase(seedRestaurants, demoGroups);
      state = connected.state;
      persistence = connected;
      console.log(`Supabase connected: ${state.restaurants.length} quán, ${state.groups.length} nhóm.`);
    } else {
      state = loadStore();
      console.warn("Chưa cấu hình Supabase; đang chạy bằng dữ liệu local. Xem .env.example để kết nối project.");
    }
    const server = createServer(state, { persistence });
    server.listen(PORT, () => console.log(`HUST lunch Team B: http://localhost:${PORT}`));
  })().catch((error) => {
    console.error(`Không khởi động được Supabase: ${error.message}`);
    process.exitCode = 1;
  });
}
