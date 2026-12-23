import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { restaurants as seedRestaurants, SOURCE_NOTES } from "./data/restaurants.js";
import { legacyRestaurants } from "./data/legacy-restaurants.js";
import { demoGroups } from "./data/demo-groups.js";
import { connectSupabase, hasSupabaseConfig } from "./data/supabase.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const PUBLIC_DIR = path.join(__dirname, "public");
const STORE_PATH = path.join(__dirname, "data", "store.json");
const MENU_PHOTOS_PATH = path.join(__dirname, "data", "menu-photos.json");

function loadMenuPhotosMap() {
  try {
    if (!fs.existsSync(MENU_PHOTOS_PATH)) return {};
    const parsed = JSON.parse(fs.readFileSync(MENU_PHOTOS_PATH, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveMenuPhotoEntry(restaurantId, entry) {
  const map = loadMenuPhotosMap();
  if (!Array.isArray(map[restaurantId])) map[restaurantId] = [];
  map[restaurantId].unshift(entry);
  fs.writeFileSync(MENU_PHOTOS_PATH, JSON.stringify(map, null, 2));
}

function validateImageDataUrl(photo) {
  if (!photo || typeof photo !== "string" || photo.length > 350000 ||
    !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(photo)) {
    return "Ảnh phải là JPEG, PNG hoặc WebP, tối đa 250 KB.";
  }
  const bytes = Buffer.from(photo.split(",")[1], "base64");
  const valid = photo.startsWith("data:image/jpeg") ? bytes[0] === 255 && bytes[1] === 216 :
    photo.startsWith("data:image/png") ? bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) :
    bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP";
  if (!valid || bytes.length > 250000) return "Ảnh không hợp lệ hoặc quá lớn.";
  return null;
}

// Tọa độ các tòa giảng đường ĐHBK Hà Nội lấy từ OpenStreetMap (© OpenStreetMap contributors).
export const BUILDINGS = [
  { id: "D9", name: "Nhà D9", lat: 21.00382, lng: 105.84413 },
  { id: "D8", name: "Nhà D8", lat: 21.00396, lng: 105.84267 },
  { id: "D7", name: "Nhà D7", lat: 21.00409, lng: 105.84491 },
  { id: "D6", name: "Nhà D6", lat: 21.0043, lng: 105.84269 },
  { id: "D5", name: "Nhà D5", lat: 21.00436, lng: 105.84495 },
  { id: "D3", name: "Nhà D3", lat: 21.00477, lng: 105.84501 },
  { id: "D3-5", name: "Nhà D3-5", lat: 21.00451, lng: 105.84528 },
  { id: "D4", name: "Nhà D4", lat: 21.00425, lng: 105.84207 },
  { id: "C1", name: "Nhà C1", lat: 21.00705, lng: 105.84314 },
  { id: "C2", name: "Nhà C2", lat: 21.0064, lng: 105.84232 },
  { id: "C3", name: "Nhà C3", lat: 21.00657, lng: 105.84399 },
  { id: "C5", name: "Nhà C5", lat: 21.00577, lng: 105.84404 },
  { id: "C7", name: "Nhà C7", lat: 21.00559, lng: 105.84504 },
  { id: "C9", name: "Nhà C9", lat: 21.00583, lng: 105.84221 },
  { id: "C10", name: "Nhà C10", lat: 21.00545, lng: 105.84406 },
  { id: "B1", name: "Nhà B1", lat: 21.0045, lng: 105.84662 },
  { id: "TC", name: "Nhà TC", lat: 21.00271, lng: 105.84651 },
  { id: "TV", name: "Thư viện Tạ Quang Bửu", lat: 21.00444, lng: 105.84413 }
];

// Quán tự đặt của bản MVP cũ: vẫn giữ trong database (cùng đánh giá) nhưng không hiển thị nữa.
const HIDDEN_RESTAURANT_IDS = new Set(legacyRestaurants.map((shop) => shop.id));
const SOURCE_BY_ID = new Map(seedRestaurants.map((shop) => [shop.id, shop.source]));

export function visibleRestaurants(list) {
  return list.filter((shop) => !HIDDEN_RESTAURANT_IDS.has(shop.id));
}

const BUFFER_MINUTES = 8;
const WALK_METERS_PER_MINUTE = 70;

function cloneSeed() {
  return structuredClone(seedRestaurants);
}

function loadStore() {
  const restaurants = cloneSeed();
  let groups = [];
  let users = [], sessions = [], resetTokens = [];
  if (fs.existsSync(STORE_PATH)) {
    try {
      const saved = JSON.parse(fs.readFileSync(STORE_PATH, "utf8"));
      const extra = saved.reviews || {};
      for (const shop of restaurants) {
        if (Array.isArray(extra[shop.id])) shop.reviews = extra[shop.id];
      }
      if (Array.isArray(saved.groups)) groups = saved.groups;
      users = saved.users || [];
      sessions = saved.sessions || [];
      resetTokens = saved.resetTokens || [];
      for (const shop of restaurants) shop.statusUpdates = saved.statusUpdates?.[shop.id] || [];
    } catch {
      groups = [];
    }
  }
  return { restaurants, groups, users, sessions, resetTokens };
}

function persist(state, storePath = STORE_PATH) {
  if (!storePath) return;
  const reviews = {};
  for (const shop of state.restaurants) reviews[shop.id] = shop.reviews;
  const statusUpdates = Object.fromEntries(state.restaurants.map(shop => [shop.id, shop.statusUpdates || []]));
  const temporary = storePath + ".tmp";
  fs.writeFileSync(temporary, JSON.stringify({ reviews, statusUpdates, groups: state.groups, users: state.users, sessions: state.sessions, resetTokens: state.resetTokens }, null, 2));
  fs.renameSync(temporary, storePath);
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

/** Độ đông theo khung giờ trưa hoặc cập nhật realtime từ người dùng. */
export function crowdAt(shop, when) {
  const date = when instanceof Date ? when : new Date(when);
  const latest = Array.isArray(shop.statusUpdates) ? shop.statusUpdates[0] : null;
  if (latest && latest.createdAt) {
    const ageMs = date.getTime() - Date.parse(latest.createdAt);
    if (ageMs >= -60000 && ageMs <= 60 * 60 * 1000) {
      return {
        level: latest.crowdLevel,
        waitMinutes: Number(latest.waitMinutes || 0),
        reliable: true,
        isLive: true,
        source: "Chủ quán cập nhật",
        updatedBy: latest.userName,
        note: latest.note || "",
        updatedAt: latest.createdAt
      };
    }
  }
  if (!shop.crowdSource) return null;
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const hour = Number(parts.find(p => p.type === "hour").value) + Number(parts.find(p => p.type === "minute").value) / 60;
  const profile = Array.isArray(shop.crowdProfile) && shop.crowdProfile.find(slot =>
    Number.isFinite(slot.startHour) && Number.isFinite(slot.endHour) &&
    hour >= slot.startHour && hour < slot.endHour &&
    ["Ít", "Trung bình", "Đông", "Vắng", "Vừa", "Hết bàn"].includes(slot.level) &&
    Number.isFinite(slot.waitMinutes) && slot.waitMinutes >= 0 && slot.waitMinutes <= 120);
  if (profile && Number.isFinite(Date.parse(shop.crowdUpdatedAt))) {
    return { level: profile.level, waitMinutes: profile.waitMinutes, reliable: true, isLive: false,
      note: profile.note || "", source: shop.crowdSource, updatedAt: shop.crowdUpdatedAt };
  }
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
    reliable: false,
    isLive: false,
    estimated: true,
    basis: "Ước tính theo khung giờ trưa",
    source: shop.crowdSource === "counter" ? "Mô hình theo khung giờ (dữ liệu mẫu)" : shop.crowdSource,
    updatedAt: shop.crowdUpdatedAt || null
  };
}

/** Lý do ngắn giải thích vì sao quán được gợi ý (theo bộ lọc cá nhân). */
function reasonsFor({ prepMinutes, spareMinutes, fits, walk, shop, rating, crowd, maxPrice }) {
  const reasons = [];
  if (fits) reasons.push(spareMinutes > 60 ? "Dư hơn 1 tiếng trước giờ vào lớp" : `Dư ${spareMinutes}p trước giờ vào lớp`);
  if (walk <= 5) reasons.push(`Gần lớp (đi bộ ${walk}p)`);
  if (shop.avgPrice <= Math.min(35000, maxPrice)) reasons.push("Vừa túi tiền");
  if (prepMinutes <= 5) reasons.push(`Lên món nhanh (~${prepMinutes}p)`);
  if (rating >= 4.5) reasons.push(`Đánh giá ${rating}★`);
  if (crowd?.reliable && ["Vắng", "Ít"].includes(crowd.level)) reasons.push("Đang vắng khách");
  return reasons.slice(0, 3);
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

/**
 * Điểm phù hợp (0–1): 35% đi bộ gần (trung bình lượt đi và về), 25% chờ + lên món nhanh, 20% giá rẻ, 20% đánh giá.
 * Đánh giá được kéo về 4.0 khi còn ít lượt, để một nhận xét 5 sao không đẩy quán lên đầu.
 */
function scoreOf({ view, shop, maxPrice }) {
  const walk = (view.walkMinutes + view.returnWalkMinutes) / 2;
  const service = view.waitEstimateMinutes + (view.quickestDish ? view.prepMinutes : shop.serviceMinutes);
  const proximity = 1 - Math.min(walk, 30) / 30;
  const speed = 1 - Math.min(service, 40) / 40;
  const budget = shop.avgPrice <= maxPrice ? 1 - shop.avgPrice / Math.max(maxPrice, 1) : 0;
  const stars = shop.reviews.reduce((sum, review) => sum + review.stars, 0);
  const rating = (stars + 4 * 3) / (shop.reviews.length + 3) / 5;
  return Math.round((0.35 * proximity + 0.25 * speed + 0.2 * budget + 0.2 * rating) * 1000) / 1000;
}

/** Món chính nhanh nhất (lên món + ăn). Quán chưa có thời gian từng món thì dùng số liệu chung của quán. */
export function quickestMeal(shop) {
  const timed = (shop.menu || []).filter((m) =>
    (m.kind || "main") === "main" && Number.isFinite(m.prepMinutes) && Number.isFinite(m.eatMinutes));
  if (!timed.length) return { prepMinutes: 0, eatMinutes: shop.eatMinutes, dish: null };
  const best = timed.reduce((a, b) => (a.prepMinutes + a.eatMinutes <= b.prepMinutes + b.eatMinutes ? a : b));
  return { prepMinutes: best.prepMinutes, eatMinutes: best.eatMinutes, dish: best.name };
}

export function buildRestaurantView(shop, building, windowInfo, filters, when) {
  const meters = Math.round(haversineMeters(building, shop));
  const walk = walkMinutes(meters);
  const crowd = crowdAt(shop, when);
  // Số phút chờ ước tính được hiển thị (có nhãn "Ước tính") thì cũng là số dùng để tính; không có nguồn thì dự phòng 8 phút.
  const wait = crowd ? crowd.waitMinutes : 8;
  const meal = quickestMeal(shop);
  const returnWalk = walkMinutes(Math.round(haversineMeters(filters.returnBuilding || building, shop)));
  const totalMinutes = walk + wait + meal.prepMinutes + meal.eatMinutes + returnWalk;
  const fitsTime = windowInfo.safeMinutes > 0 && totalMinutes <= windowInfo.safeMinutes && totalMinutes <= filters.maxTotalMinutes;
  const margin = windowInfo.safeMinutes - totalMinutes;
  const back = new Date(new Date(windowInfo.now).getTime() + totalMinutes * 60000);
  const aspects = speedHygiene(shop);
  const rating = ratingOf(shop);
  return {
    id: shop.id,
    name: shop.name,
    category: shop.category,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    image: shop.image,
    avgPrice: shop.avgPrice,
    dishes: (shop.menu || []).map((item) => item.name),
    rating,
    reviewCount: shop.reviews.length,
    speed: aspects.speed,
    hygiene: aspects.hygiene,
    distanceMeters: meters,
    walkMinutes: walk,
    returnWalkMinutes: returnWalk,
    marginMinutes: margin,
    prepMinutes: meal.prepMinutes,
    eatMinutes: meal.eatMinutes,
    quickestDish: meal.dish,
    serviceMinutes: shop.serviceMinutes,
    waitMinutes: crowd?.reliable ? crowd.waitMinutes : null,
    waitEstimateMinutes: wait,
    totalMinutes,
    spareMinutes: margin,
    fits: fitsTime,
    safety: fitsTime ? (margin >= 12 ? "safe" : "tight") : "late",
    reasons: reasonsFor({ prepMinutes: meal.dish ? meal.prepMinutes : shop.serviceMinutes, spareMinutes: margin, fits: fitsTime, walk, shop, rating, crowd, maxPrice: filters.maxPrice }),
    backBy: back.toISOString(),
    crowd,
    isDemo: Boolean(shop.isDemo),
    statusUpdates: (shop.statusUpdates || []).slice(0, 5),
    score: 0,
    best: false,
    mapsUrl: `https://www.google.com/maps/dir/?api=1&origin=${building.lat},${building.lng}&destination=${shop.lat},${shop.lng}`
  };
}

/**
 * Thứ tự gắn nhãn "Gợi ý tốt nhất" (dùng chung cho cá nhân và nhóm): chỉ quán ăn bữa chính;
 * quán "an toàn" (dư >= 12 phút) xếp theo điểm phù hợp, rồi mới đến quán sát giờ, quán dư nhiều hơn đứng trước.
 */
function availabilityTier(crowd) {
  if (!crowd?.reliable) return 1;
  if (crowd.level === "Hết bàn") return 2;
  return 0;
}

function crowdRank(crowd) {
  if (!crowd?.reliable) return 4;
  if (crowd.level === "Vắng" || crowd.level === "Ít") return 0;
  if (crowd.level === "Vừa" || crowd.level === "Trung bình") return 1;
  if (crowd.level === "Đông") return 2;
  return 3;
}

function rankForBest(views) {
  return views
    .filter((view) => !/tráng miệng|đồ uống/i.test(view.category))
    .sort((a, b) =>
      availabilityTier(a.crowd) - availabilityTier(b.crowd) ||
      a.distanceMeters - b.distanceMeters ||
      crowdRank(a.crowd) - crowdRank(b.crowd) ||
      b.score - a.score);
}

export function queryRestaurants(state, params, now = new Date()) {
  const fallbackBuilding = BUILDINGS.find((item) => item.id === params.building) || BUILDINGS[0];
  const hasGps = Number.isFinite(Number(params.lat)) && Number.isFinite(Number(params.lng)) && params.lat !== undefined && params.lng !== undefined && params.lat !== "" && params.lng !== "";
  const building = hasGps
    ? { id: fallbackBuilding.id, name: "Vị trí hiện tại", lat: Number(params.lat), lng: Number(params.lng) }
    : fallbackBuilding;
  const windowInfo = safeWindow(params.nextClassAt, now);
  const filters = {
    returnBuilding: BUILDINGS.find(item => item.id === params.returnBuilding) || fallbackBuilding,
    maxDistanceM: numberOr(params.maxDistanceM, 2000),
    maxPrice: numberOr(params.maxPrice, 120000),
    minRating: numberOr(params.minRating, 0),
    maxTotalMinutes: numberOr(params.maxTotalMinutes, 180)
  };
  const when = params.at ? new Date(params.at) : now;
  const excludedByTime = 0;
  let excludedByFilter = 0;
  const views = [];
  for (const shop of state.restaurants) {
    const view = buildRestaurantView(shop, building, windowInfo, filters, when);
    view.score = scoreOf({ view, shop, maxPrice: filters.maxPrice });
    const distanceOk = view.distanceMeters <= filters.maxDistanceM;
    const priceOk = view.avgPrice <= filters.maxPrice;
    const ratingOk = view.rating >= filters.minRating;
    if (!distanceOk || !priceOk || !ratingOk) {
      excludedByFilter += 1;
      continue;
    }
    views.push(view);
  }
  const ranked = rankForBest(views);
  ranked.slice(0, 3).forEach((view) => {
    view.best = true;
    view.recommendationReason = `Cách ${view.distanceMeters}m, trong ngân sách`;
  });
  const sort = params.sort || "score";
  views.sort((a, b) => compareSort(a, b, sort));
  return {
    building,
    safe: { ...windowInfo, building },
    window: { ...windowInfo, building },
    filters,
    excludedByTime,
    excludedByFilter,
    restaurants: views
  };
}

function compareSort(a, b, sort) {
  const tierDiff = availabilityTier(a.crowd) - availabilityTier(b.crowd);
  if (tierDiff !== 0) return tierDiff;
  if (sort === "distance") return a.distanceMeters - b.distanceMeters || crowdRank(a.crowd) - crowdRank(b.crowd);
  if (sort === "price") return a.avgPrice - b.avgPrice || a.distanceMeters - b.distanceMeters || crowdRank(a.crowd) - crowdRank(b.crowd);
  if (sort === "rating") return b.rating - a.rating || a.distanceMeters - b.distanceMeters || crowdRank(a.crowd) - crowdRank(b.crowd);
  // Mặc định: đưa Chưa cập nhật & Hết bàn xuống dưới; các quán còn lại xếp theo khoảng cách trước, sau đó theo độ đông (vắng trước, đông sau).
  return a.distanceMeters - b.distanceMeters || crowdRank(a.crowd) - crowdRank(b.crowd) || b.score - a.score;
}

function numberOr(value, fallback) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function publicShop(shop, building, windowInfo, when, returnBuilding = building) {
  const filters = { returnBuilding, maxDistanceM: 99999, maxPrice: 99999999, minRating: 0, maxTotalMinutes: 9999 };
  const view = buildRestaurantView(shop, building, windowInfo, filters, when);
  view.score = scoreOf({ view, shop, maxPrice: Math.max(shop.avgPrice, 1) });
  const reviews = [...shop.reviews].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  const source = shop.source || SOURCE_BY_ID.get(shop.id) || null;
  return { ...view, menu: shop.menu, menuPhotos: shop.menuPhotos || [], reviews, sourceNote: source ? SOURCE_NOTES[source] : null };
}

const SECURITY_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), camera=(), microphone=()"
};

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let totalBytes = 0;
    req.on("data", (chunk) => {
      totalBytes += chunk.length;
      if (totalBytes > 400000) {
        reject(Object.assign(new Error("Dữ liệu gửi lên quá lớn."), { status: 413 }));
        return;
      }
      if (totalBytes <= 400000) chunks.push(chunk);
    });
    req.on("end", () => {
      if (totalBytes > 400000) return;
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
    ...SECURITY_HEADERS,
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
  return `${prefix}-${crypto.randomBytes(6).toString("hex")}`;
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
    const origins = group.members.map(member => BUILDINGS.find(b => b.id === member.preferences?.building)).filter(Boolean);
    if (!origins.length) origins.push(building);
    const walk = shop ? Math.max(...origins.map(origin => walkMinutes(haversineMeters(origin, shop)))) : 999;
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

function groupPreferences(body, fallbackBuilding) {
  const building = BUILDINGS.find(b => b.id === body.building) || BUILDINGS.find(b => b.id === fallbackBuilding) || BUILDINGS[0];
  return {
    building: building.id,
    returnBuilding: BUILDINGS.find(b => b.id === body.returnBuilding)?.id || building.id,
    nextClassAt: Number.isFinite(Date.parse(body.nextClassAt)) ? new Date(body.nextClassAt).toISOString() : null,
    maxPrice: Math.max(15000, Math.min(120000, numberOr(body.maxPrice, 120000))),
    maxDistanceM: Math.max(150, Math.min(5000, numberOr(body.maxDistanceM, 2000))),
    minRating: Math.max(0, Math.min(5, numberOr(body.minRating, 0))),
    maxTotalMinutes: Math.max(20, Math.min(180, numberOr(body.maxTotalMinutes, 180)))
  };
}

function groupCandidates(state, group, now = new Date()) {
  const members = group.members.filter(member => member.preferences);
  if (!members.length) return [];
  const end = group.lunchEndAt && new Date(group.lunchEndAt);
  const start = group.lunchStartAt ? new Date(Math.max(+now, Date.parse(group.lunchStartAt))) : now;
  const lists = members.map(member => {
    const prefs = member.preferences;
    const declared = prefs.nextClassAt && new Date(prefs.nextClassAt);
    // Phòng cũ không có khung giờ kết thúc: giờ học đã qua coi như chưa khai báo.
    const next = declared && !end && +declared <= +now ? null : declared;
    const deadline = next && end ? new Date(Math.min(+next, +end)) : next || end || new Date(+now + 180 * 60000);
    return queryRestaurants(state, { ...prefs, nextClassAt: deadline.toISOString() }, start).restaurants;
  });
  const candidates = lists[0].filter(shop => lists.every(list => list.some(item => item.id === shop.id))).map(shop => {
    const views = lists.map(list => list.find(item => item.id === shop.id));
    const marginMinutes = Math.min(...views.map(item => item.marginMinutes));
    const distanceMeters = Math.max(...views.map(item => item.distanceMeters));
    const totalMinutes = Math.max(...views.map(item => item.totalMinutes));
    return { ...shop, best: false, marginMinutes, spareMinutes: marginMinutes, safety: marginMinutes >= 12 ? "safe" : "tight", distanceMeters, totalMinutes,
      score: views.reduce((sum, item) => sum + item.score, 0) / views.length,
      recommendationReason: `Phù hợp ${members.length} thành viên đã khai báo, dư ít nhất ${marginMinutes} phút` };
  });
  rankForBest(candidates).slice(0,3).forEach(shop => { shop.best = true; });
  return candidates.sort((a, b) => compareSort(a, b, "score"));
}

/** Bảng phiếu kèm cờ eligible: quán còn hợp với mọi thành viên lúc này. Quán chốt được luôn là dòng eligible đầu tiên. */
function groupTally(state, group, candidates = groupCandidates(state, group)) {
  const building = BUILDINGS.find((item) => item.id === group.buildingId) || BUILDINGS[0];
  const limited = group.status === "open" && group.members.some((member) => member.preferences);
  const allowed = new Set(candidates.map((shop) => shop.id));
  return tallyVotes(group, state.restaurants, building)
    .map((row) => ({ ...row, eligible: !limited || allowed.has(row.restaurantId) }))
    .sort((a, b) => Number(b.eligible) - Number(a.eligible));
}

function publicMember(member) {
  const { guestToken, ...safe } = member;
  return safe;
}

function groupPayload(state, group) {
  const building = BUILDINGS.find((item) => item.id === group.buildingId) || BUILDINGS[0];
  const recommendations = groupCandidates(state, group);
  const tally = groupTally(state, group, recommendations);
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
    members: group.members.map(publicMember),
    voteDeadline: group.voteDeadline || null,
    votingClosed: Boolean(group.voteDeadline && Date.parse(group.voteDeadline) <= Date.now()),
    lunchStartAt: group.lunchStartAt || null,
    lunchEndAt: group.lunchEndAt || null,
    recommendations,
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
  const types = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".svg": "image/svg+xml"
  };
  res.writeHead(200, {
    ...SECURITY_HEADERS,
    "Content-Type": types[path.extname(filePath)] || "application/octet-stream"
  });
  fs.createReadStream(filePath).pipe(res);
}

export function createRequestHandler(state = loadStore(), options = {}) {
  const storePath = options.persist === false ? null : STORE_PATH;
  const persistence = options.persistence || null;
  state.restaurants = visibleRestaurants(state.restaurants);
  validateSeed(state.restaurants);
  if (!Array.isArray(state.users)) state.users = [];
  if (!Array.isArray(state.sessions)) state.sessions = [];
  if (!Array.isArray(state.resetTokens)) state.resetTokens = [];
  const enforceAuth = Boolean(options.enforceAuth);
  const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
  const sendResetEmail = options.sendResetEmail || (process.env.SMTP_URL && process.env.MAIL_FROM && process.env.APP_URL
    ? async (email, token) => {
      const { default: nodemailer } = await import("nodemailer");
      const link = new URL("/", process.env.APP_URL);
      link.searchParams.set("reset", token);
      await nodemailer.createTransport(process.env.SMTP_URL).sendMail({
        from: process.env.MAIL_FROM, to: email,
        subject: "Khôi phục mật khẩu Kịp giờ ăn trưa",
        text: `Mở liên kết để đổi mật khẩu trong 15 phút: ${link.href}`
      });
    }
    : null);

  function buildSessionCookie(req, token, maxAgeSeconds) {
    const isHttps = req.headers["x-forwarded-proto"] === "https" || Boolean(process.env.VERCEL);
    return `hust_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}${isHttps ? "; Secure" : ""}`;
  }

  function hashPassword(password, salt) {
    return crypto.scryptSync(password, salt, 64).toString("hex");
  }

  function verifyPassword(password, salt, expectedHash) {
    const actual = Buffer.from(hashPassword(password, salt), "hex");
    const expected = Buffer.from(expectedHash, "hex");
    return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
  }

  function getAuthToken(req) {
    const auth = req.headers.authorization || "";
    if (auth.startsWith("Bearer ")) return auth.slice(7).trim();
    const cookie = req.headers.cookie || "";
    const match = cookie.match(/(?:^|;\s*)hust_session=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : null;
  }

  /** Quán do tài khoản này làm chủ. Quyền chỉ gán từ phía quản trị (scripts/set-owner.mjs), không có API tự nhận. */
  function ownedShops(user) {
    const ids = Array.isArray(user?.owned_restaurant_ids) ? user.owned_restaurant_ids : [];
    return state.restaurants.filter((shop) => ids.includes(shop.id)).map((shop) => ({ id: shop.id, name: shop.name }));
  }

  function toPublicUser(user) {
    return {
      id: user.id,
      username: user.username,
      displayName: user.display_name || user.displayName,
      avatarColor: user.avatar_color || user.avatarColor || "#059669",
      ownedRestaurants: ownedShops(user)
    };
  }

  async function getCurrentUser(req) {
    const token = getAuthToken(req);
    if (!token) return { user: null, expired: false };
    let session = null;
    if (persistence?.findSession) {
      try { session = await persistence.findSession(token); } catch { session = null; }
    }
    if (!session) session = state.sessions.find((s) => s.token === token) || null;
    if (!session) return { user: null, expired: false };
    const expiresAt = session.expires_at || session.expiresAt;
    if (expiresAt && Date.parse(expiresAt) < Date.now()) {
      state.sessions = state.sessions.filter((s) => s.token !== token);
      if (persistence?.deleteSession) {
        try { await persistence.deleteSession(token); } catch {}
      }
      return { user: null, expired: true };
    }
    const userId = session.user_id || session.userId;
    let user = null;
    if (persistence?.findUserById) {
      try { user = await persistence.findUserById(userId); } catch { user = null; }
    }
    if (!user) user = state.users.find((u) => u.id === userId) || null;
    if (!user || user.is_active === false) return { user: null, expired: false };
    return {
      user: toPublicUser(user),
      expired: false
    };
  }

  const rateBuckets = new Map();
  function checkRateLimit(req, limit = 25, windowMs = 60000) {
    const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
    const now = Date.now();
    const bucket = rateBuckets.get(ip) || { count: 0, resetAt: now + windowMs };
    if (now > bucket.resetAt) {
      bucket.count = 0;
      bucket.resetAt = now + windowMs;
    }
    bucket.count += 1;
    rateBuckets.set(ip, bucket);
    return bucket.count <= limit;
  }

  function sendWithCookie(res, status, data, cookieValue) {
    if (!persistence && status < 400) persist(state, storePath);
    const headers = { ...SECURITY_HEADERS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
    if (cookieValue !== undefined) headers["Set-Cookie"] = cookieValue;
    res.writeHead(status, headers);
    res.end(JSON.stringify(data));
  }

  function memberFor(group, user, body) {
    if (user) return group.members.find(member => member.userId === user.id);
    if (body.guestToken) return group.members.find(member => !member.userId && member.guestToken === body.guestToken);
    if (!enforceAuth) return group.members.find(member => !member.userId && member.id === body.memberId);
    return null;
  }
  async function saveReview(restaurantId, review) {
    if (persistence) return persistence.saveReview(restaurantId, review);
    persist(state, storePath);
  }
  /** Ảnh thực đơn: ưu tiên Supabase; chưa có bảng thì dùng file trên máy (Vercel không cho ghi file). */
  async function loadMenuPhotos(shop) {
    if (!storePath && !persistence) return shop.menuPhotos || [];
    const local = loadMenuPhotosMap()[shop.id];
    let remote = [];
    if (persistence?.loadMenuPhotos) {
      try { remote = await persistence.loadMenuPhotos(shop.id); } catch {}
    }
    return [...remote, ...(Array.isArray(local) ? local : [])];
  }
  async function saveMenuPhoto(shop, entry) {
    if (persistence?.saveMenuPhoto) {
      try { return await persistence.saveMenuPhoto(shop.id, entry); } catch (err) {
        if (process.env.VERCEL) throw err;
        console.warn("Chưa lưu được ảnh lên Supabase, tạm lưu trên máy:", err.message);
      }
    }
    if (storePath || persistence) saveMenuPhotoEntry(shop.id, entry);
    else shop.menuPhotos = [entry, ...(shop.menuPhotos || [])];
  }
  async function saveGroup(group, creating = false) {
    if (persistence) return persistence.saveGroup(group, creating);
    persist(state, storePath);
  }
  async function findGroup(code, includeClosed = false) {
    let group = state.groups.find(item => item.code === code) || null;
    if (persistence?.loadGroup) {
      group = await persistence.loadGroup(code);
      const idx = state.groups.findIndex(item => item.code === code);
      if (group) {
        if (idx >= 0) state.groups[idx] = group;
        else state.groups.push(group);
      } else if (idx >= 0) {
        state.groups.splice(idx, 1);
      }
    }
    if (group?.status === "closed" && !includeClosed) {
      throw Object.assign(new Error("Phòng đã kết thúc sau bữa ăn."), { status: 410 });
    }
    return group;
  }
  const handle = async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || "localhost"}`);
    try {
      if (url.pathname === "/api/health") return send(res, 200, { ok: true, supabase: hasSupabaseConfig(), timestamp: new Date().toISOString() });
      if (url.pathname === "/api/auth/me" && req.method === "GET") {
        const { user, expired } = await getCurrentUser(req);
        if (expired) {
          return sendWithCookie(res, 200, { user: null, expired: true }, buildSessionCookie(req, "", 0));
        }
        return send(res, 200, { user, expired: false });
      }
      if (url.pathname === "/api/auth/register" && req.method === "POST") {
        if (!checkRateLimit(req)) return send(res, 429, { error: "Quá nhiều yêu cầu, vui lòng thử lại sau 1 phút." });
        const body = await readBody(req);
        const email = String(body.email || "").trim().toLowerCase();
        const username = String(body.username || "").trim().toLowerCase();
        const password = String(body.password || "");
        const displayName = String(body.displayName || username).trim();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return send(res, 400, { error: "Email không hợp lệ.", field: "email" });
        }
        if (!/^[a-z0-9_]{3,24}$/.test(username)) {
          return send(res, 400, { error: "Tên đăng nhập 3–24 ký tự (chữ thường, số, _).", field: "username" });
        }
        if (password.length < 6) {
          return send(res, 400, { error: "Mật khẩu tối thiểu 6 ký tự.", field: "password" });
        }

        let existingUser = state.users.find((u) => u.username === username);
        if (!existingUser && persistence?.findUserByUsername) {
          try { existingUser = await persistence.findUserByUsername(username); } catch { existingUser = null; }
        }
        if (existingUser) return send(res, 409, { error: "Tên đăng nhập đã tồn tại.", field: "username" });

        let existingEmail = state.users.find((u) => u.email && u.email.toLowerCase() === email);
        if (!existingEmail && persistence?.findUserByEmail) {
          try { existingEmail = await persistence.findUserByEmail(email); } catch { existingEmail = null; }
        }
        if (existingEmail) return send(res, 409, { error: "Email đã được đăng ký.", field: "email" });

        const colors = ["#059669", "#0f766e", "#1d4ed8", "#b45309", "#6d28d9"];
        const salt = crypto.randomBytes(16).toString("hex");
        const userRow = {
          id: idOf("usr"),
          email,
          username,
          display_name: displayName.slice(0, 40),
          password_hash: hashPassword(password, salt),
          salt,
          avatar_color: colors[Math.floor(Math.random() * colors.length)],
          email_verified: true,
          is_active: true
        };
        state.users.push(userRow);
        if (persistence?.createUser) {
          try {
            await persistence.createUser(userRow);
          } catch (err) {
            // Backward compatibility if migration_v3.sql hasn't been run yet
            if (String(err.message).includes("email")) {
              const { email: _e, email_verified: _ev, is_active: _ia, ...legacyRow } = userRow;
              await persistence.createUser(legacyRow);
            } else if (!String(err.message).includes("users")) {
              throw err;
            }
          }
        }
        const token = crypto.randomBytes(32).toString("hex");
        const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
        state.sessions.push({ token, user_id: userRow.id, expires_at: expiresAt });
        if (persistence?.createSession) {
          try { await persistence.createSession({ token, user_id: userRow.id, expires_at: expiresAt }); } catch {}
        }
        const user = toPublicUser(userRow);
        return sendWithCookie(res, 201, { user }, buildSessionCookie(req, token, SESSION_TTL_SECONDS));
      }
      if (url.pathname === "/api/auth/login" && req.method === "POST") {
        if (!checkRateLimit(req)) return send(res, 429, { error: "Quá nhiều lần đăng nhập, vui lòng thử lại sau 1 phút." });
        const body = await readBody(req);
        const rawUsername = String(body.username || "").trim();
        if (rawUsername.includes("@") || !/^[a-z0-9_]{3,24}$/i.test(rawUsername)) {
          return send(res, 400, { error: "Vui lòng nhập tên đăng nhập hợp lệ (không dùng email)." });
        }
        const username = rawUsername.toLowerCase();
        const password = String(body.password || "");
        let user = state.users.find((u) => u.username === username);
        if (!user && persistence?.findUserByUsername) {
          try { user = await persistence.findUserByUsername(username); } catch { user = null; }
        }
        if (user && user.is_active === false) {
          return send(res, 403, { error: "Tài khoản đã bị vô hiệu hóa." });
        }
        if (!user || !verifyPassword(password, user.salt, user.password_hash)) {
          return send(res, 401, { error: "Tên đăng nhập hoặc mật khẩu không đúng." });
        }
        const token = crypto.randomBytes(32).toString("hex");
        const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
        state.sessions.push({ token, user_id: user.id, expires_at: expiresAt });
        if (persistence?.createSession) {
          try { await persistence.createSession({ token, user_id: user.id, expires_at: expiresAt }); } catch {}
        }
        return sendWithCookie(res, 200, { user: toPublicUser(user) }, buildSessionCookie(req, token, SESSION_TTL_SECONDS));
      }
      if (url.pathname === "/api/auth/logout" && req.method === "POST") {
        const token = getAuthToken(req);
        if (token) {
          state.sessions = state.sessions.filter((s) => s.token !== token);
          if (persistence?.deleteSession) {
            try { await persistence.deleteSession(token); } catch {}
          }
        }
        return sendWithCookie(res, 200, { ok: true }, buildSessionCookie(req, "", 0));
      }
      if (url.pathname === "/api/auth/profile" && req.method === "PATCH") {
        const { user } = await getCurrentUser(req);
        if (!user) return send(res, 401, { error: "Vui lòng đăng nhập." });
        const body = await readBody(req);
        const displayName = String(body.displayName || "").trim().slice(0, 40);
        const avatarColor = String(body.avatarColor || user.avatarColor || "#059669").trim();
        if (displayName.length < 2 || displayName.length > 40) {
          return send(res, 400, { error: "Tên hiển thị từ 2 đến 40 ký tự." });
        }
        if (!/^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
          return send(res, 400, { error: "Mã màu không hợp lệ." });
        }
        const localUser = state.users.find((u) => u.id === user.id);
        if (localUser) {
          localUser.display_name = displayName;
          localUser.avatar_color = avatarColor;
        }
        if (persistence?.updateUserProfile) {
          try { await persistence.updateUserProfile(user.id, { display_name: displayName, avatar_color: avatarColor }); } catch {}
        }
        if (!persistence) persist(state, storePath);
        return send(res, 200, {
          user: { ...user, displayName, avatarColor }
        });
      }
      if (url.pathname === "/api/auth/forgot-password" && req.method === "POST") {
        if (!sendResetEmail) return send(res, 503, { error: "Dịch vụ email khôi phục chưa được cấu hình." });
        if (!checkRateLimit(req)) return send(res, 429, { error: "Vui lòng thử lại sau 1 phút." });
        const body = await readBody(req);
        const email = String(body.email || "").trim().toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          return send(res, 400, { error: "Vui lòng nhập email hợp lệ." });
        }
        let user = state.users.find((u) => u.email && u.email.toLowerCase() === email);
        if (!user && persistence?.findUserByEmail) {
          try { user = await persistence.findUserByEmail(email); } catch { user = null; }
        }
        if (user) {
          const resetToken = crypto.randomBytes(24).toString("hex");
          const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
          const record = { token: resetToken, user_id: user.id, expires_at: expiresAt, used_at: null };
          if (persistence?.createPasswordResetToken) await persistence.createPasswordResetToken(record);
          state.resetTokens.push(record);
          if (!persistence) persist(state, storePath);
          await sendResetEmail(email, resetToken);
        }
        if (!persistence) persist(state, storePath);
        return send(res, 200, {
          ok: true,
          message: "Nếu email tồn tại trong hệ thống, hướng dẫn khôi phục mật khẩu đã được gửi."
        });
      }
      if (url.pathname === "/api/auth/reset-password" && req.method === "POST") {
        if (!checkRateLimit(req)) return send(res, 429, { error: "Vui lòng thử lại sau 1 phút." });
        const body = await readBody(req);
        const token = String(body.token || "").trim();
        const newPassword = String(body.newPassword || "");
        if (!token || newPassword.length < 6) {
          return send(res, 400, { error: "Token hoặc mật khẩu mới không hợp lệ (tối thiểu 6 ký tự)." });
        }
        let record = state.resetTokens.find((t) => t.token === token);
        if (!record && persistence?.findPasswordResetToken) {
          try { record = await persistence.findPasswordResetToken(token); } catch { record = null; }
        }
        if (!record || record.used_at || Date.parse(record.expires_at) < Date.now()) {
          return send(res, 400, { error: "Liên kết khôi phục không hợp lệ hoặc đã hết hạn." });
        }
        const salt = crypto.randomBytes(16).toString("hex");
        const passwordHash = hashPassword(newPassword, salt);
        const localUser = state.users.find((u) => u.id === record.user_id);
        if (localUser) {
          localUser.salt = salt;
          localUser.password_hash = passwordHash;
        }
        if (persistence?.updateUserPassword) await persistence.updateUserPassword(record.user_id, passwordHash, salt);
        record.used_at = new Date().toISOString();
        if (persistence?.markResetTokenUsed) await persistence.markResetTokenUsed(token);
        state.sessions = state.sessions.filter((s) => s.user_id !== record.user_id);
        if (persistence?.deleteUserSessions) await persistence.deleteUserSessions(record.user_id);
        if (!persistence) persist(state, storePath);
        return send(res, 200, { ok: true, message: "Đổi mật khẩu thành công. Vui lòng đăng nhập lại." });
      }
      const statusMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)\/status$/);
      if (statusMatch && req.method === "POST") {
        const { user } = await getCurrentUser(req);
        if (!user) return send(res, 401, { error: "Vui lòng đăng nhập để cập nhật tình hình quán." });
        const shop = state.restaurants.find((item) => item.id === statusMatch[1]);
        if (!shop) return notFound(res);
        if (!user.ownedRestaurants.some((item) => item.id === shop.id)) {
          return send(res, 403, { error: "Chỉ chủ quán mới được cập nhật tình hình quán này." });
        }
        const body = await readBody(req);
        const crowdLevel = String(body.crowdLevel || "");
        const waitMinutes = Number(body.waitMinutes);
        const note = String(body.note || "").trim().slice(0, 140);
        if (!["Vắng", "Vừa", "Đông", "Hết bàn"].includes(crowdLevel)) {
          return send(res, 400, { error: "Mức độ đông không hợp lệ." });
        }
        if (!Number.isFinite(waitMinutes) || waitMinutes < 0 || waitMinutes > 120) {
          return send(res, 400, { error: "Thời gian chờ từ 0 đến 120 phút." });
        }
        const update = {
          id: idOf("st"),
          userId: user.id,
          userName: user.displayName,
          crowdLevel,
          waitMinutes: Math.round(waitMinutes),
          note,
          createdAt: new Date().toISOString()
        };
        if (persistence?.saveStatusUpdate) await persistence.saveStatusUpdate(shop.id, update);
        if (!Array.isArray(shop.statusUpdates)) shop.statusUpdates = [];
        shop.statusUpdates.unshift(update);
        if (!persistence) persist(state, storePath);
        return send(res, 201, { update });
      }
      if (url.pathname === "/api/buildings" && req.method === "GET") return send(res, 200, { buildings: BUILDINGS });
      if (url.pathname === "/api/safe-window" && req.method === "GET") {
        const building = BUILDINGS.find((item) => item.id === url.searchParams.get("building")) || BUILDINGS[0];
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        const windowInfo = safeWindow(url.searchParams.get("nextClassAt"), now);
        return send(res, 200, { ...windowInfo, building });
      }
      if (url.pathname === "/api/restaurants" && req.method === "GET") {
        if (persistence?.loadStatusUpdates) {
          try {
            const allUpdates = await persistence.loadStatusUpdates();
            for (const shop of state.restaurants) {
              shop.statusUpdates = allUpdates.filter((u) => u.restaurantId === shop.id);
            }
          } catch {}
        }
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        return send(res, 200, queryRestaurants(state, Object.fromEntries(url.searchParams), now));
      }
      const detailMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)$/);
      if (detailMatch && req.method === "GET") {
        const shop = state.restaurants.find((item) => item.id === detailMatch[1]);
        if (!shop) return notFound(res);
        if (persistence?.loadReviews) {
          try { shop.reviews = await persistence.loadReviews(shop.id); } catch {}
        }
        if (persistence?.loadStatusUpdates) {
          try { shop.statusUpdates = await persistence.loadStatusUpdates(shop.id); } catch {}
        }
        shop.menuPhotos = await loadMenuPhotos(shop);
        const building = BUILDINGS.find((item) => item.id === url.searchParams.get("building")) || BUILDINGS[0];
        const now = url.searchParams.get("now") ? new Date(url.searchParams.get("now")) : new Date();
        const windowInfo = safeWindow(url.searchParams.get("nextClassAt"), now);
        const when = url.searchParams.get("at") ? new Date(url.searchParams.get("at")) : now;
        return send(res, 200, { building, safe: windowInfo, restaurant: publicShop(shop, building, windowInfo, when, BUILDINGS.find(b => b.id === url.searchParams.get("returnBuilding")) || building) });
      }
      const reviewMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)\/reviews$/);
      if (reviewMatch && req.method === "POST") {
        const { user } = await getCurrentUser(req);
        if (enforceAuth && !user) return send(res, 401, { error: "Vui lòng đăng nhập để gửi đánh giá." });
        const shop = state.restaurants.find((item) => item.id === reviewMatch[1]);
        if (!shop) return notFound(res);
        const body = await readBody(req);
        const author = user ? user.displayName : String(body.author || "").trim();
        const text = String(body.text || "").trim();
        const stars = Number(body.stars);
        const speed = Number(body.speed);
        const hygiene = Number(body.hygiene);
        if (author.length < 2 || text.length < 5) return send(res, 400, { error: "Cần tên và nhận xét ngắn." });
        for (const value of [stars, speed, hygiene]) {
          if (!Number.isInteger(value) || value < 1 || value > 5) return send(res, 400, { error: "Điểm phải từ 1 đến 5." });
        }
        const photo = body.photo || null;
        if (photo) {
          const imgError = validateImageDataUrl(photo);
          if (imgError) return send(res, 400, { error: imgError });
        }
        const review = {
          id: idOf("rv"),
          photo,
          userId: user?.id || null,
          author,
          stars,
          speed,
          hygiene,
          text,
          createdAt: new Date().toISOString()
        };
        if (persistence) await saveReview(shop.id, review);
        shop.reviews.push(review);
        if (!persistence) await saveReview(shop.id, review);
        return send(res, 201, { review });
      }
      const menuPhotoMatch = url.pathname.match(/^\/api\/restaurants\/([^/]+)\/menu-photos$/);
      if (menuPhotoMatch && req.method === "POST") {
        const { user } = await getCurrentUser(req);
        if (enforceAuth && !user) return send(res, 401, { error: "Vui lòng đăng nhập để tải ảnh thực đơn." });
        const shop = state.restaurants.find((item) => item.id === menuPhotoMatch[1]);
        if (!shop) return notFound(res);
        const body = await readBody(req);
        const imgError = validateImageDataUrl(body.photo);
        if (imgError) return send(res, 400, { error: imgError });
        const entry = {
          id: idOf("mp"),
          photo: body.photo,
          author: user?.displayName || "Thành viên",
          createdAt: new Date().toISOString()
        };
        try {
          await saveMenuPhoto(shop, entry);
        } catch (err) {
          console.error("Không lưu được ảnh thực đơn:", err.message);
          return send(res, 503, { error: "Chưa lưu được ảnh thực đơn. Kiểm tra database đã chạy migration_v5.sql chưa." });
        }
        return send(res, 201, { menuPhoto: entry });
      }
      if (url.pathname === "/api/groups" && req.method === "POST") {
        const { user } = await getCurrentUser(req);
        if (enforceAuth && !user) return send(res, 401, { error: "Vui lòng đăng nhập để tạo nhóm ăn." });
        const body = await readBody(req);
        const name = String(body.name || "").trim();
        const hostName = user ? user.displayName : String(body.hostName || "").trim();
        if (name.length < 2 || hostName.length < 2) return send(res, 400, { error: "Cần tên nhóm và tên hiển thị." });
        const host = { id: idOf("mb"), name: hostName, userId: user?.id || null,
          ...(body.preferences ? { preferences: groupPreferences(body.preferences, body.buildingId) } : {}) };
        if (!user) host.guestToken = crypto.randomBytes(24).toString("hex");
        const timeRe = /^([01]\d|2[0-3]):[0-5]\d$/;
        const lunchStart = timeRe.test(String(body.lunchStart)) ? String(body.lunchStart) : "11:30";
        const lunchEnd = timeRe.test(String(body.lunchEnd)) ? String(body.lunchEnd) : "13:00";
        if (!body.lunchStartAt && lunchEnd <= lunchStart) return send(res, 400, { error: "Giờ kết thúc ăn trưa phải sau giờ bắt đầu." });
        const lunchStartAt = body.lunchStartAt ? Date.parse(body.lunchStartAt) : null;
        const lunchEndAt = body.lunchEndAt ? Date.parse(body.lunchEndAt) : null;
        const voteDeadline = body.voteDeadline ? Date.parse(body.voteDeadline) : null;
        if ((body.lunchStartAt && (!Number.isFinite(lunchStartAt) || (lunchEndAt && lunchStartAt >= lunchEndAt))) ||
            (body.lunchEndAt && (!Number.isFinite(lunchEndAt) || lunchEndAt <= Date.now())) ||
            (body.voteDeadline && (!Number.isFinite(voteDeadline) || voteDeadline <= Date.now() || (lunchEndAt && voteDeadline > lunchEndAt)))) {
          return send(res, 400, { error: "Thời hạn phải trong tương lai và trước giờ kết thúc ăn." });
        }
        let code;
        do { code = idOf("nhom").slice(-6); } while (state.groups.some(group => group.code === code));
        const group = {
          code,
          name,
          lunchStart,
          lunchEnd,
          lunchStartAt: lunchStartAt ? new Date(lunchStartAt).toISOString() : null,
          lunchEndAt: lunchEndAt ? new Date(lunchEndAt).toISOString() : null,
          voteDeadline: voteDeadline ? new Date(voteDeadline).toISOString() : null,
          buildingId: BUILDINGS.some((item) => item.id === body.buildingId) ? body.buildingId : "D9",
          hostId: host.id,
          status: "open",
          members: [host],
          votes: [],
          winnerId: null
        };
        state.groups.push(group);
        try { await saveGroup(group, true); }
        catch (error) { state.groups = state.groups.filter(item => item !== group); throw error; }
        const payload = groupPayload(state, group);
        return send(res, 201, { ...payload, member: host });
      }
      if (url.pathname === "/api/groups/demo" && req.method === "GET") {
        const groups = state.groups
          .filter((group) => group.isDemo && group.status !== "closed")
          .map((group) => groupPayload(state, group));
        return send(res, 200, { groups });
      }
      if (url.pathname === "/api/groups/mine" && req.method === "GET") {
        const { user } = await getCurrentUser(req);
        if (!user) return send(res, 200, { groups: [] });
        const source = persistence?.loadGroupsForUser ? await persistence.loadGroupsForUser(user.id) : state.groups;
        const groups = source
          .filter((group) => group.status !== "closed" && !group.isDemo && Array.isArray(group.members) && group.members.some((m) => m.userId === user.id))
          .map((group) => {
            const member = group.members.find((m) => m.userId === user.id);
            return {
              code: group.code,
              name: group.name,
              status: group.status,
              lunchStart: group.lunchStart,
              lunchEnd: group.lunchEnd,
              buildingId: group.buildingId,
              memberCount: group.members.length,
              member
            };
          });
        return send(res, 200, { groups });
      }
      const groupMatch = url.pathname.match(/^\/api\/groups\/([^/]+)$/);
      if (groupMatch && req.method === "GET") {
        const group = await findGroup(groupMatch[1]);
        if (!group) return notFound(res);
        return send(res, 200, groupPayload(state, group));
      }
      const joinMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/join$/);
      if (joinMatch && req.method === "POST") {
        // Người được mời chỉ cần nhập tên hiển thị, không bắt buộc đăng nhập.
        const { user: currentUser } = await getCurrentUser(req);
        const group = await findGroup(joinMatch[1]);
        if (!group) return notFound(res);
        const body = await readBody(req);
        const displayName = currentUser ? currentUser.displayName : String(body.displayName || "").trim().slice(0, 40);
        if (displayName.length < 2) return send(res, 400, { error: "Nhập tên hiển thị để vào phòng." });
        let member = memberFor(group, currentUser, body);
        if (!member && group.status === "confirmed") return send(res, 409, { error: "Nhóm đã chốt quán." });
        if (!member) {
          member = { id: idOf("mb"), name: displayName, userId: currentUser?.id || null };
          if (!currentUser) member.guestToken = crypto.randomBytes(24).toString("hex");
          group.members.push(member);
        }
        if (body.preferences) member.preferences = groupPreferences(body.preferences, group.buildingId);
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 201, { ...payload, member });
      }
      const voteMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/votes$/);
      if (voteMatch && req.method === "POST") {
        const { user: currentUser } = await getCurrentUser(req);
        const group = await findGroup(voteMatch[1]);
        if (!group) return notFound(res);
        if (group.status === "confirmed") return send(res, 409, { error: "Nhóm đã chốt quán." });
        const body = await readBody(req);
        const member = memberFor(group, currentUser, body);
        if (!member) return send(res, 403, { error: "Bạn chưa ở trong phòng." });
        if (group.voteDeadline && Date.parse(group.voteDeadline) <= Date.now()) return send(res, 409, { error: "Đã hết hạn bình chọn." });
        if (!Array.isArray(body.restaurantIds)) return send(res, 400, { error: "Danh sách bình chọn không hợp lệ." });
        const memberId = member.id;
        const restaurantIds = [...new Set((body.restaurantIds || []).map(String))].filter((id) =>
          state.restaurants.some((shop) => shop.id === id)
        );
        if (restaurantIds.length !== new Set(body.restaurantIds.map(String)).size) return send(res, 400, { error: "Quán không hợp lệ." });
        if (group.members.some(m => m.preferences)) {
          const candidates = new Set(groupCandidates(state, group).map(shop => shop.id));
          const prior = new Set(group.votes.find(vote => vote.memberId === memberId)?.restaurantIds || []);
          if (restaurantIds.some(id => !candidates.has(id) && !prior.has(id))) return send(res, 400, { error: "Quán không phù hợp điều kiện nhóm." });
        }
        group.votes = group.votes.filter((vote) => vote.memberId !== memberId);
        if (restaurantIds.length > 0) {
          group.votes.push({ memberId, restaurantIds, at: new Date().toISOString() });
        }
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 200, payload);
      }
      const confirmMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/confirm$/);
      if (confirmMatch && req.method === "POST") {
        const group = await findGroup(confirmMatch[1]);
        if (!group) return notFound(res);
        const body = await readBody(req);
        const { user } = await getCurrentUser(req);
        if (memberFor(group, user, body)?.id !== group.hostId) return send(res, 403, { error: "Chỉ trưởng nhóm được chốt quán." });
        if (group.status === "confirmed") return send(res, 200, groupPayload(state, group));
        const tally = groupTally(state, group);
        if (!tally.length) return send(res, 400, { error: "Chưa có phiếu để chốt." });
        const winner = tally.find((row) => row.eligible);
        if (!winner) {
          return send(res, 409, { error: "Các quán đã được bình chọn không còn kịp giờ hoặc không hợp điều kiện của cả nhóm. Hãy gia hạn và bình chọn lại." });
        }
        group.status = "confirmed";
        group.winnerId = winner.restaurantId;
        await saveGroup(group);
        const payload = groupPayload(state, group);
        publish(group.code, payload);
        return send(res, 200, payload);
      }
      // Kết thúc bữa ăn: giữ lại phòng và thành viên, đặt lại trạng thái để bình chọn lượt mới.
      const finishMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/(finish|reset)$/);
      if (finishMatch && req.method === "POST") {
        const group = await findGroup(finishMatch[1], true);
        if (!group) return notFound(res);
        const body = await readBody(req);
        const { user } = await getCurrentUser(req);
        if (memberFor(group, user, body)?.id !== group.hostId) return send(res, 403, { error: "Chỉ trưởng nhóm được mở lại bình chọn." });
        if (group.status === "open") {
          return send(res, 200, groupPayload(state, group));
        }
        if (group.status !== "confirmed") return send(res, 409, { error: "Cần chốt quán trước khi kết thúc lượt ăn." });
        const reopened = {
          ...group,
          status: "open",
          winnerId: null,
          winner: null,
          closedAt: null,
          votes: [],
          voteDeadline: new Date(Date.now() + 15 * 60000).toISOString()
        };
        const index = state.groups.findIndex(item => item.code === group.code);
        if (!persistence) state.groups[index] = reopened;
        try {
          await saveGroup(reopened);
        } catch (error) {
          if (!persistence) state.groups[index] = group;
          throw error;
        }
        const cachedIndex = state.groups.findIndex(item => item.code === group.code);
        if (cachedIndex >= 0) state.groups[cachedIndex] = reopened;
        else state.groups.push(reopened);
        const payload = groupPayload(state, reopened);
        publish(group.code, payload);
        return send(res, 200, payload);
      }
      const streamMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/stream$/);
      if (streamMatch && req.method === "GET") {
        const group = await findGroup(streamMatch[1]);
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
      const preferencesMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/preferences$/);
      if (preferencesMatch && req.method === "PATCH") {
        const group = await findGroup(preferencesMatch[1]);
        if (!group) return notFound(res);
        const { user } = await getCurrentUser(req);
        const body = await readBody(req);
        const member = memberFor(group, user, body);
        if (!member) return send(res, 403, { error: "Bạn chưa ở trong phòng." });
        if (group.status !== "open") return send(res, 409, { error: "Nhóm đã chốt quán." });
        member.preferences = groupPreferences(body.preferences || {}, group.buildingId);
        await saveGroup(group);
        return send(res, 200, groupPayload(state, group));
      }
      const leaveMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/leave$/);
      if (leaveMatch && req.method === "POST") {
        const group = await findGroup(leaveMatch[1]);
        if (!group) return notFound(res);
        const { user } = await getCurrentUser(req);
        const member = memberFor(group, user, await readBody(req));
        if (!member) return send(res, 403, { error: "Bạn chưa ở trong phòng." });
        if (group.status !== "open") return send(res, 200, groupPayload(state, group));
        if (member.id === group.hostId) return send(res, 409, { error: "Trưởng nhóm cần chốt quán trước khi rời phòng." });
        group.members = group.members.filter((item) => item.id !== member.id);
        group.votes = group.votes.filter((vote) => vote.memberId !== member.id);
        await saveGroup(group);
        return send(res, 200, groupPayload(state, group));
      }
      const deadlineMatch = url.pathname.match(/^\/api\/groups\/([^/]+)\/deadline$/);
      if (deadlineMatch && req.method === "PATCH") {
        const group = await findGroup(deadlineMatch[1]);
        if (!group) return notFound(res);
        const { user } = await getCurrentUser(req);
        const body = await readBody(req);
        if (memberFor(group, user, body)?.id !== group.hostId) return send(res, 403, { error: "Chỉ trưởng nhóm được đặt hạn." });
        if (group.status !== "open") return send(res, 409, { error: "Nhóm đã chốt quán." });
        const deadline = Date.parse(body.voteDeadline);
        if (!Number.isFinite(deadline) || deadline <= Date.now() || (group.lunchEndAt && deadline > Date.parse(group.lunchEndAt))) return send(res, 400, { error: "Hạn bình chọn không hợp lệ." });
        group.voteDeadline = new Date(deadline).toISOString();
        await saveGroup(group);
        return send(res, 200, groupPayload(state, group));
      }
      if (url.pathname.startsWith("/api/")) return notFound(res);
      return serveStatic(req, res, url);
    } catch (error) {
      send(res, error.status || 500, { error: error.message || "Lỗi máy chủ" });
    }
  };
  const groupWrites = new Map();
  return async (req, res) => {
    const pathname = new URL(req.url, "http://localhost").pathname;
    const match = pathname.match(/^\/api\/groups\/([^/]+)\/(join|votes|confirm|preferences|deadline|leave|finish|reset)$/);
    if (!match || !["POST", "PATCH"].includes(req.method)) return handle(req, res);
    const key = match[1];
    const previous = groupWrites.get(key) || Promise.resolve();
    const pending = previous.catch(() => {}).then(() => handle(req, res));
    groupWrites.set(key, pending);
    try { await pending; } finally { if (groupWrites.get(key) === pending) groupWrites.delete(key); }
  };
}

export function createServer(state = loadStore(), options = {}) {
  return http.createServer(createRequestHandler(state, options));
}

let vercelHandlerPromise = null;

async function getVercelHandler() {
  if (hasSupabaseConfig()) {
    const connected = await connectSupabase(seedRestaurants, demoGroups);
    return createRequestHandler(connected.state, { persistence: connected, enforceAuth: true });
  }
  return createRequestHandler(loadStore(), { persist: false, enforceAuth: true });
}

export default async function handler(req, res) {
  if (!vercelHandlerPromise) {
    vercelHandlerPromise = getVercelHandler().catch((err) => {
      vercelHandlerPromise = null;
      throw err;
    });
  }
  const handle = await vercelHandlerPromise;
  return handle(req, res);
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
    const server = createServer(state, { persistence, enforceAuth: true });
    server.listen(PORT, () => console.log(`HUST lunch Team B: http://localhost:${PORT}`));
  })().catch((error) => {
    console.error(`Không khởi động được Supabase: ${error.message}`);
    process.exitCode = 1;
  });
}
