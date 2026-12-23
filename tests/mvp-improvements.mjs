import assert from "node:assert/strict";
import { createServer, crowdAt } from "../server.js";
import { restaurants } from "../data/restaurants.js";

const state = { restaurants: structuredClone(restaurants), groups: [] };
const server = createServer(state, { persist: false, enforceAuth: true });
await new Promise(resolve => server.listen(0, resolve));
const base = "http://127.0.0.1:" + server.address().port;
const request = async (path, method = "GET", body, cookie) => {
  const response = await fetch(base + path, {
    method,
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: response.status, data: await response.json(), cookie: response.headers.get("set-cookie")?.split(";")[0] };
};

const now = Date.now();
const nextClassAt = new Date(now + 180 * 60000).toISOString();
const preferences = { building: "D9", returnBuilding: "C1", nextClassAt, maxPrice: 120000, maxDistanceM: 2000, minRating: 0, maxTotalMinutes: 180 };
try {
  const profileShop = { ...state.restaurants[0], crowdSource: "Test verified counter", crowdUpdatedAt: new Date(now).toISOString(), crowdProfile: [{ startHour: 0, endHour: 24, waitMinutes: 7, level: "Trung bình" }] };
  assert.equal(crowdAt(profileShop, new Date(now)).reliable, true);
  assert.equal(crowdAt(profileShop, new Date(now)).waitMinutes, 7);
  assert.equal(crowdAt(state.restaurants[0], new Date(now)).reliable, false);
  const list = await request("/api/restaurants?" + new URLSearchParams(preferences));
  assert.equal(list.status, 200);
  assert.equal(list.data.safe.safeMinutes, list.data.window.safeMinutes);
  assert.ok(list.data.restaurants.length >= 3);
  assert.equal(list.data.restaurants.filter(shop => shop.best).length, 3);
  for (const shop of list.data.restaurants) {
    assert.equal(shop.marginMinutes, list.data.safe.safeMinutes - shop.totalMinutes);
    assert.ok(shop.returnWalkMinutes >= 3);
    if (shop.best) assert.ok(shop.recommendationReason);
  }
  const host = await request("/api/auth/register", "POST", { username: "host_test", email: "host@example.com", password: "testpass" });
  assert.equal(host.status, 201);
  const group = await request("/api/groups", "POST", {
    name: "MVP test", hostName: "Host", buildingId: "D9", preferences,
    lunchStartAt: new Date(now + 60000).toISOString(), lunchEndAt: nextClassAt,
    voteDeadline: new Date(now + 30 * 60000).toISOString()
  }, host.cookie);
  assert.equal(group.status, 201);
  const code = group.data.code;
  const guest = await request("/api/groups/" + code + "/join", "POST", { displayName: "Guest", preferences: { ...preferences, maxPrice: 35000 } });
  assert.equal(guest.status, 201);
  assert.ok(guest.data.member.guestToken);
  assert.ok(guest.data.members.every(member => !member.guestToken));
  assert.ok(guest.data.recommendations.length >= 2);
  assert.ok(guest.data.recommendations.every(shop => shop.avgPrice <= 35000));
  const choices = guest.data.recommendations.slice(0, 2).map(shop => shop.id);
  const vote = await request("/api/groups/" + code + "/votes", "POST", { guestToken: guest.data.member.guestToken, restaurantIds: choices });
  assert.equal(vote.status, 200);
  assert.deepEqual(vote.data.votes[0].restaurantIds, choices);
  const forged = await request("/api/groups/" + code + "/confirm", "POST", { memberId: group.data.hostId });
  assert.equal(forged.status, 403);
  const denied = await request("/api/groups/" + code + "/deadline", "PATCH", { guestToken: guest.data.member.guestToken, voteDeadline: nextClassAt });
  assert.equal(denied.status, 403);
  const hostVote = await request("/api/groups/" + code + "/votes", "POST", { restaurantIds: [choices[0]] }, host.cookie);
  assert.equal(hostVote.status, 200);
  assert.equal(hostVote.data.tally[0].votes, 2);
  const deadline = await request("/api/groups/" + code + "/deadline", "PATCH", { voteDeadline: new Date(now + 15 * 60000).toISOString() }, host.cookie);
  assert.equal(deadline.status, 200);
  state.groups.find(item => item.code === code).voteDeadline = new Date(now - 1000).toISOString();
  const closed = await request("/api/groups/" + code);
  assert.equal(closed.data.votingClosed, true);
  assert.equal((await request("/api/groups/" + code + "/votes", "POST", { restaurantIds: [] }, host.cookie)).status, 409);
  assert.equal((await request("/api/groups/" + code + "/confirm", "POST", {}, host.cookie)).data.winner.id, choices[0]);
  const photo = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aW1sAAAAASUVORK5CYII=";
  const review = await request("/api/restaurants/" + choices[0] + "/reviews", "POST", { stars: 5, speed: 4, hygiene: 5, text: "Test ảnh đánh giá", photo }, host.cookie);
  assert.equal(review.status, 201);
  assert.equal(review.data.review.photo, photo);
  const detail = await request("/api/restaurants/" + choices[0] + "?" + new URLSearchParams(preferences));
  assert.equal(detail.data.restaurant.reviews[0].photo, photo);
  assert.equal((await request("/api/restaurants/" + choices[0] + "/reviews", "POST", { stars: 5, speed: 4, hygiene: 5, text: "Invalid photo", photo: "data:image/png;base64,AAAA" }, host.cookie)).status, 400);
  const report = { crowdLevel: "Vừa", waitMinutes: 5, note: "Test" };
  const statusPath = "/api/restaurants/" + choices[0] + "/status";
  assert.equal((await request(statusPath, "POST", report)).status, 401);
  assert.equal((await request(statusPath, "POST", report, host.cookie)).status, 403);
  // Người dùng không tự phong mình làm chủ quán được qua đăng ký hay sửa hồ sơ.
  const sneaky = await request("/api/auth/register", "POST", { username: "sneaky", email: "sneaky@example.com", password: "testpass", owned_restaurant_ids: [choices[0]] });
  assert.deepEqual(sneaky.data.user.ownedRestaurants, []);
  await request("/api/auth/profile", "PATCH", { displayName: "Sneaky", owned_restaurant_ids: [choices[0]] }, sneaky.cookie);
  assert.equal((await request(statusPath, "POST", report, sneaky.cookie)).status, 403);
  state.users.find(item => item.username === "host_test").owned_restaurant_ids = [choices[0]];
  assert.equal((await request("/api/restaurants/" + choices[1] + "/status", "POST", report, host.cookie)).status, 403);
  const crowd = await request("/api/restaurants/" + choices[0] + "/status", "POST", { crowdLevel: "Vừa", waitMinutes: 5, note: "Test" }, host.cookie);
  assert.equal(crowd.status, 201);
  const updated = await request("/api/restaurants/" + choices[0] + "?" + new URLSearchParams(preferences));
  assert.equal(updated.data.restaurant.crowd.isLive, true);
  assert.equal(updated.data.restaurant.crowd.waitMinutes, 5);
  assert.ok(updated.data.restaurant.crowd.updatedAt);
  console.log("MVP improvements: time, group preferences, guest, multi-vote, deadline, authentication, review photo and crowd status OK");
} finally {
  server.close();
}
