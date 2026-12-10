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
    image: row.image,
    menu: row.menu || [],
    reviews: reviews.filter((review) => review.restaurant_id === row.id).map((review) => ({
      id: review.id,
      author: review.author,
      stars: review.stars,
      speed: review.speed,
      hygiene: review.hygiene,
      text: review.text,
      createdAt: review.created_at
    })),
    isDemo: row.is_demo
  };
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
  await request("lunch_groups?on_conflict=code", {
    method: "POST",
    headers: { Prefer: "resolution=ignore-duplicates,return=minimal" },
    body: JSON.stringify(seedGroups.map((group) => ({ code: group.code, data: group })))
  });

  const [restaurantRows, reviewRows, groupRows] = await Promise.all([
    request("restaurants?select=*&order=name.asc"),
    request("reviews?select=*&order=created_at.desc"),
    request("lunch_groups?select=data")
  ]);
  const state = {
    restaurants: restaurantRows.map((row) => fromRestaurantRow(row, reviewRows)),
    groups: groupRows.map((row) => row.data)
  };

  return {
    state,
    saveReview(restaurantId, review) {
      return request("reviews", {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify({
          id: review.id,
          restaurant_id: restaurantId,
          author: review.author,
          stars: review.stars,
          speed: review.speed,
          hygiene: review.hygiene,
          text: review.text,
          created_at: review.createdAt
        })
      });
    },
    saveGroup(group) {
      return request("lunch_groups?on_conflict=code", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify({ code: group.code, data: group, updated_at: new Date().toISOString() })
      });
    }
  };
}
