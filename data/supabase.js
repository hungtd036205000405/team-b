import fs from "node:fs";
import path from "node:path";

const requiredEnv = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"];

const envFile = path.resolve(process.cwd(), ".env");
if (fs.existsSync(envFile)) {
  for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
    const entry = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!entry || process.env[entry[1]] !== undefined) continue;
    const value = entry[2].replace(/^(["'])(.*)\1$/, "$2");
    process.env[entry[1]] = value;
  }
}

export function hasSupabaseConfig(env = process.env) {
  return requiredEnv.every((key) => Boolean(env[key]?.trim()));
}

function toRestaurantRow(shop) {
  return {
    id: shop.id,
    name: shop.name,
    category: shop.category,
    address: shop.address,
    lat: shop.lat,
    lng: shop.lng,
    avg_price: shop.avgPrice,
    eat_minutes: shop.eatMinutes,
    service_minutes: shop.serviceMinutes,
    crowd_source: shop.crowdSource,
    crowd_updated_at: shop.crowdUpdatedAt || null,
    crowd_profile: shop.crowdProfile || [],
    image: shop.image,
    menu: shop.menu,
    is_demo: Boolean(shop.isDemo)
  };
}

function fromRestaurantRow(row, reviews) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    address: row.address,
    lat: Number(row.lat),
    lng: Number(row.lng),
    avgPrice: Number(row.avg_price),
    eatMinutes: Number(row.eat_minutes),
    serviceMinutes: Number(row.service_minutes),
    crowdSource: row.crowd_source,
    crowdUpdatedAt: row.crowd_updated_at || null,
    crowdProfile: row.crowd_profile || [],
    image: row.image,
    menu: row.menu || [],
    reviews: reviews.filter((review) => review.restaurant_id === row.id).map((review) => ({
      id: review.id,
      author: review.author,
      stars: review.stars,
      speed: review.speed,
      hygiene: review.hygiene,
      text: review.text,
      photo: review.photo || null,
      createdAt: review.created_at
    })),
    isDemo: row.is_demo
  };
}

/**
 * Thêm/cập nhật (upsert) quán, đánh giá mẫu và nhóm demo lên Supabase. Không xóa dòng nào.
 * Dùng cho scripts/sync-real-data.mjs khi bộ dữ liệu quán trong code thay đổi.
 */
export async function syncSeedData(seedRestaurants, seedGroups = [], env = process.env) {
  if (!hasSupabaseConfig(env)) throw new Error(`Thiếu cấu hình Supabase: ${requiredEnv.join(" và ")}`);
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = { apikey: serviceKey, "Content-Type": "application/json" };
  if (!serviceKey.startsWith("sb_secret_")) headers.Authorization = `Bearer ${serviceKey}`;
  async function upsert(table, conflict, rows, mode) {
    if (!rows.length) return 0;
    const res = await fetch(`${baseUrl}/rest/v1/${table}?on_conflict=${conflict}`, {
      method: "POST",
      headers: { ...headers, Prefer: `resolution=${mode},return=minimal` },
      body: JSON.stringify(rows)
    });
    if (!res.ok) throw new Error(`Supabase ${res.status} (${table}): ${await res.text()}`);
    return rows.length;
  }
  const restaurants = await upsert("restaurants", "id", seedRestaurants.map(toRestaurantRow), "merge-duplicates");
  const reviews = await upsert("reviews", "id", seedRestaurants.flatMap((shop) => shop.reviews.map((review) => ({
    id: review.id,
    restaurant_id: shop.id,
    author: review.author,
    stars: review.stars,
    speed: review.speed,
    hygiene: review.hygiene,
    text: review.text,
    created_at: review.createdAt
  }))), "ignore-duplicates");
  const groups = await upsert("lunch_groups", "code", seedGroups.map((group) => ({
    code: group.code,
    data: group,
    updated_at: new Date().toISOString()
  })), "merge-duplicates");
  return { restaurants, reviews, groups };
}

export async function connectSupabase(seedRestaurants, seedGroups = [], env = process.env) {
  if (!hasSupabaseConfig(env)) throw new Error(`Thiếu cấu hình Supabase: ${requiredEnv.join(" và ")}`);
  const baseUrl = env.SUPABASE_URL.replace(/\/+$/, "");
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY;
  const headers = {
    apikey: serviceKey,
    "Content-Type": "application/json"
  };
  // New sb_secret_* keys are opaque API keys, not JWTs. Legacy service_role keys are JWTs.
  if (!serviceKey.startsWith("sb_secret_")) headers.Authorization = `Bearer ${serviceKey}`;

  async function request(tablePath, options = {}) {
    const response = await fetch(`${baseUrl}/rest/v1/${tablePath}`, {
      ...options,
      headers: { ...headers, ...(options.headers || {}) }
    });
    const text = await response.text();
    let payload;
    try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
    if (!response.ok) {
      const detail = typeof payload === "string" ? payload : payload?.message || payload?.details || JSON.stringify(payload);
      throw new Error(`Supabase ${response.status}: ${detail}`);
    }
    return payload;
  }

  const existingRestaurants = await request("restaurants?select=id&limit=1");
  if (!existingRestaurants.length && seedRestaurants?.length) {
    await request("restaurants?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(seedRestaurants.map(toRestaurantRow))
    });
    const seedReviews = seedRestaurants.flatMap((shop) => shop.reviews.map((review) => ({
      id: review.id,
      restaurant_id: shop.id,
      author: review.author,
      stars: review.stars,
      speed: review.speed,
      hygiene: review.hygiene,
      text: review.text,
      created_at: review.createdAt
    })));
    await request("reviews?on_conflict=id", {
      method: "POST",
      headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
      body: JSON.stringify(seedReviews)
    });
    if (seedGroups?.length) {
      await request("lunch_groups?on_conflict=code", {
        method: "POST",
        headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
        body: JSON.stringify(seedGroups.map((group) => ({ code: group.code, data: group })))
      });
    }
  }

  const [restaurantRows, reviewRows, groupRows] = await Promise.all([
    request("restaurants?select=*&order=name.asc"),
    request("reviews?select=*&order=created_at.desc"),
    request("lunch_groups?select=data")
  ]);

  let statusRows = [];
  try {
    statusRows = await request("restaurant_status_updates?select=*&order=created_at.desc&limit=200");
  } catch {
    statusRows = [];
  }

  const state = {
    restaurants: restaurantRows.map((row) => {
      const shop = fromRestaurantRow(row, reviewRows);
      shop.statusUpdates = statusRows
        .filter((s) => s.restaurant_id === row.id)
        .map((s) => ({
          id: s.id,
          userId: s.user_id,
          userName: s.user_name,
          crowdLevel: s.crowd_level,
          waitMinutes: Number(s.wait_minutes),
          note: s.note || "",
          createdAt: s.created_at
        }));
      return shop;
    }),
    groups: groupRows.map((row) => row.data),
    users: [],
    sessions: []
  };

  return {
    state,
    async findUserByUsername(username) {
      const rows = await request(`users?username=ilike.${encodeURIComponent(username)}&limit=1`);
      return rows[0] || null;
    },
    async findUserByEmail(email) {
      const rows = await request(`users?email=ilike.${encodeURIComponent(email)}&limit=1`);
      return rows[0] || null;
    },
    async findUserById(id) {
      const rows = await request(`users?id=eq.${encodeURIComponent(id)}&limit=1`);
      return rows[0] || null;
    },
    async createUser(user) {
      const rows = await request("users", {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(user)
      });
      return rows[0];
    },
    async updateUserPassword(userId, passwordHash, salt) {
      await request(`users?id=eq.${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ password_hash: passwordHash, salt })
      });
    },
    async updateUserProfile(userId, fields) {
      await request(`users?id=eq.${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(fields)
      });
    },
    /** Gán toàn bộ danh sách quán của một chủ quán (mảng rỗng = thu hồi quyền). */
    async setOwnedRestaurants(userId, restaurantIds) {
      const rows = await request(`users?id=eq.${encodeURIComponent(userId)}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ owned_restaurant_ids: restaurantIds })
      });
      return rows[0]?.owned_restaurant_ids || [];
    },
    async createSession(session) {
      await request("sessions", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(session)
      });
    },
    async findSession(token) {
      const rows = await request(`sessions?token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows[0] || null;
    },
    async deleteSession(token) {
      await request(`sessions?token=eq.${encodeURIComponent(token)}`, {
        method: "DELETE"
      });
    },
    async deleteUserSessions(userId) {
      await request(`sessions?user_id=eq.${encodeURIComponent(userId)}`, {
        method: "DELETE"
      });
    },
    async createPasswordResetToken(row) {
      await request("password_reset_tokens", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(row)
      });
    },
    async findPasswordResetToken(token) {
      const rows = await request(`password_reset_tokens?token=eq.${encodeURIComponent(token)}&limit=1`);
      return rows[0] || null;
    },
    async markResetTokenUsed(token) {
      await request(`password_reset_tokens?token=eq.${encodeURIComponent(token)}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ used_at: new Date().toISOString() })
      });
    },
    async loadStatusUpdates(restaurantId = null) {
      const filter = restaurantId
        ? `restaurant_id=eq.${encodeURIComponent(restaurantId)}&`
        : "";
      const rows = await request(`restaurant_status_updates?${filter}select=*&order=created_at.desc&limit=100`);
      return rows.map((s) => ({
        id: s.id,
        restaurantId: s.restaurant_id,
        userId: s.user_id,
        userName: s.user_name,
        crowdLevel: s.crowd_level,
        waitMinutes: Number(s.wait_minutes),
        note: s.note || "",
        createdAt: s.created_at
      }));
    },
    async saveStatusUpdate(restaurantId, update) {
      const body = {
        id: update.id,
        restaurant_id: restaurantId,
        user_id: update.userId || null,
        user_name: update.userName,
        crowd_level: update.crowdLevel,
        wait_minutes: update.waitMinutes,
        note: update.note || "",
        created_at: update.createdAt
      };
      return request("restaurant_status_updates", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(body)
      });
    },
    async loadReviews(restaurantId) {
      const rows = await request(`reviews?restaurant_id=eq.${encodeURIComponent(restaurantId)}&select=*&order=created_at.desc`);
      return rows.map((review) => ({
        id: review.id,
        userId: review.user_id || null,
        author: review.author,
        stars: review.stars,
        speed: review.speed,
        hygiene: review.hygiene,
        text: review.text,
        photo: review.photo || null,
        createdAt: review.created_at
      }));
    },
    async saveReview(restaurantId, review) {
      const body = {
        id: review.id,
        restaurant_id: restaurantId,
        author: review.author,
        stars: review.stars,
        speed: review.speed,
        hygiene: review.hygiene,
        text: review.text,
        created_at: review.createdAt
      };
      if (review.userId) body.user_id = review.userId;
      if (review.photo) body.photo = review.photo;
      try {
        return await request("reviews", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify(body)
        });
      } catch (err) {
        if (body.user_id && String(err.message).includes("user_id")) {
          delete body.user_id;
          return request("reviews", {
            method: "POST",
            headers: { Prefer: "return=minimal" },
            body: JSON.stringify(body)
          });
        }
        throw err;
      }
    },
    async loadMenuPhotos(restaurantId) {
      const rows = await request(`menu_photos?restaurant_id=eq.${encodeURIComponent(restaurantId)}&select=id,photo,author,created_at&order=created_at.desc&limit=12`);
      return rows.map((row) => ({ id: row.id, photo: row.photo, author: row.author, createdAt: row.created_at }));
    },
    async saveMenuPhoto(restaurantId, entry) {
      return request("menu_photos", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ id: entry.id, restaurant_id: restaurantId, photo: entry.photo, author: entry.author, created_at: entry.createdAt })
      });
    },
    async loadGroup(code) {
      const rows = await request(`lunch_groups?code=eq.${encodeURIComponent(code)}&select=data&limit=1`);
      return rows[0]?.data || null;
    },
    async loadGroupsForUser(userId) {
      const filter = encodeURIComponent(JSON.stringify({ members: [{ userId }] }));
      const rows = await request(`lunch_groups?data=cs.${filter}&select=data`);
      return rows.map(row => row.data);
    },
    async saveGroup(group, creating = false) {
      const values = { data: group, updated_at: new Date().toISOString() };
      if (creating) {
        return request("lunch_groups", {
          method: "POST",
          headers: { Prefer: "return=minimal" },
          body: JSON.stringify({ code: group.code, ...values })
        });
      }
      // A request with an old cached copy must never reopen a closed room.
      const rows = await request(`lunch_groups?code=eq.${encodeURIComponent(group.code)}&data->>status=neq.closed`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(values)
      });
      if (!rows?.length) throw Object.assign(new Error("Phòng đã kết thúc hoặc không còn tồn tại."), { status: 410 });
      return rows[0];
    }
  };
}
