const PERIODS = ["06:45", "07:35", "08:30", "09:20", "10:15", "11:05", "12:30", "13:20", "14:15", "15:05", "16:00", "16:50"];
const FILTER_KEY = "team-b-filters";
const CLASS_KEY = "team-b-class";
const SESSION_KEY = "team-b-session";

const els = {
  building: document.querySelector("#building"),
  nextClass: document.querySelector("#next-class"),
  countdown: document.querySelector("#countdown"),
  bannerCopy: document.querySelector("#banner-copy"),
  distance: document.querySelector("#distance"),
  distanceLabel: document.querySelector("#distance-label"),
  price: document.querySelector("#price"),
  priceLabel: document.querySelector("#price-label"),
  rating: document.querySelector("#rating"),
  minutes: document.querySelector("#minutes"),
  minutesLabel: document.querySelector("#minutes-label"),
  sort: document.querySelector("#sort"),
  filterHint: document.querySelector("#filter-hint"),
  list: document.querySelector("#list"),
  listMeta: document.querySelector("#list-meta"),
  groupPanel: document.querySelector("#group-panel"),
  detail: document.querySelector("#detail"),
  join: document.querySelector("#join"),
  lightbox: document.querySelector("#lightbox"),
  lightboxImg: document.querySelector("#lightbox-img"),
  modePersonal: document.querySelector("#mode-personal"),
  modeGroup: document.querySelector("#mode-group")
};

const state = {
  buildings: [],
  mode: "personal",
  result: null,
  session: loadJson(SESSION_KEY, {}),
  stream: null
};

init();

async function init() {
  const savedFilters = loadJson(FILTER_KEY, null);
  const savedClass = loadJson(CLASS_KEY, null);
  if (savedFilters) {
    els.distance.value = savedFilters.maxDistanceM;
    els.price.value = savedFilters.maxPrice;
    els.rating.value = String(savedFilters.minRating);
    els.minutes.value = savedFilters.maxTotalMinutes;
    els.sort.value = savedFilters.sort;
  }
  const buildingData = await api("/api/buildings");
  state.buildings = buildingData.buildings;
  els.building.innerHTML = state.buildings.map((building) => `<option value="${building.id}">${escapeHtml(building.name)}</option>`).join("");
  if (savedClass?.building) els.building.value = savedClass.building;
  els.nextClass.value = savedClass?.nextClassAt || toLocalInput(suggestClass(new Date(), 1));
  paintFilterLabels();
  bind();
  const joinCode = new URLSearchParams(location.search).get("join");
  if (joinCode) await openJoin(joinCode);
  else if (state.session.code && state.session.memberId) {
    state.mode = state.session.mode || "group";
    await refreshGroup();
  }
  setMode(state.mode);
  await refreshList();
  tick();
  setInterval(tick, 1000);
  setInterval(refreshList, 60000);
}

function bind() {
  for (const el of [els.building, els.nextClass, els.distance, els.price, els.rating, els.minutes, els.sort]) {
    el.addEventListener("change", async () => {
      paintFilterLabels();
      saveLocal();
      await refreshList();
    });
    el.addEventListener("input", paintFilterLabels);
  }
  document.querySelector("#use-next-gap").addEventListener("click", async () => {
    els.nextClass.value = toLocalInput(suggestClass(new Date(), 40));
    saveLocal();
    await refreshList();
  });
  els.modePersonal.addEventListener("click", () => switchMode("personal"));
  els.modeGroup.addEventListener("click", () => switchMode("group"));
  document.querySelector("#open-filters").addEventListener("click", openFilters);
  document.querySelector("#close-filters").addEventListener("click", closeFilters);
  document.querySelector("#filter-scrim").addEventListener("click", closeFilters);
  document.querySelectorAll("[data-nav]").forEach((button) => button.addEventListener("click", () => {
    if (button.dataset.nav === "filters") openFilters();
    else switchMode(button.dataset.nav === "group" ? "group" : "personal");
  }));
  document.querySelector("#lightbox-close").addEventListener("click", closeZoom);
  els.lightbox.addEventListener("click", (event) => {
    if (event.target === els.lightbox) closeZoom();
  });
}

function setMode(mode) {
  state.mode = mode;
  els.modePersonal.classList.toggle("active", mode === "personal");
  els.modeGroup.classList.toggle("active", mode === "group");
  els.groupPanel.hidden = mode !== "group";
  if (mode === "group") renderGroup();
  document.querySelectorAll("[data-nav]").forEach((button) => {
    button.classList.toggle("active", button.dataset.nav === (mode === "group" ? "group" : "personal"));
  });
}

function openFilters() {
  document.body.classList.add("filters-open");
  document.querySelector("#filter-scrim").hidden = false;
}

function closeFilters() {
  document.body.classList.remove("filters-open");
  document.querySelector("#filter-scrim").hidden = true;
}

async function switchMode(mode) {
  setMode(mode);
  state.session.mode = mode;
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
  if (mode === "group" && !state.session.code) renderGroup();
}

function filters() {
  return {
    building: els.building.value || "D9",
    nextClassAt: new Date(els.nextClass.value).toISOString(),
    maxDistanceM: Number(els.distance.value),
    maxPrice: Number(els.price.value),
    minRating: Number(els.rating.value),
    maxTotalMinutes: Number(els.minutes.value),
    sort: els.sort.value
  };
}

function saveLocal() {
  const current = filters();
  localStorage.setItem(FILTER_KEY, JSON.stringify({
    maxDistanceM: current.maxDistanceM,
    maxPrice: current.maxPrice,
    minRating: current.minRating,
    maxTotalMinutes: current.maxTotalMinutes,
    sort: current.sort
  }));
  localStorage.setItem(CLASS_KEY, JSON.stringify({
    building: current.building,
    nextClassAt: els.nextClass.value
  }));
}

function paintFilterLabels() {
  const meters = Number(els.distance.value);
  const walk = Math.max(3, Math.round(meters / 70));
  els.distanceLabel.textContent = `${meters} m · khoảng ${walk} phút đi bộ`;
  els.priceLabel.textContent = formatVnd(Number(els.price.value));
  els.minutesLabel.textContent = `${els.minutes.value} phút`;
}

async function refreshList() {
  if (!els.nextClass.value) return;
  const query = new URLSearchParams(filters());
  state.result = await api(`/api/restaurants?${query}`);
  renderBannerStatic();
  renderList();
}

function tick() {
  if (!els.nextClass.value) return;
  const diff = new Date(els.nextClass.value).getTime() - Date.now();
  els.countdown.textContent = diff <= 0 ? "Đã đến giờ" : formatDuration(diff);
}

function renderBannerStatic() {
  const safe = state.result?.safe;
  if (!safe) return;
  const building = state.buildings.find((item) => item.id === els.building.value);
  if (safe.minutesUntilClass <= 0) {
    els.bannerCopy.textContent = "Tiết này đã bắt đầu. Chọn giờ vào lớp kế tiếp để tính lại quán kịp về.";
  } else if (safe.safeMinutes < 25) {
    els.bannerCopy.textContent = `Còn ${safe.safeMinutes} phút ăn an toàn trước ${building?.name || "lớp"} (đã trừ ${safe.bufferMinutes} phút vào lớp). Hầu hết quán sẽ bị loại.`;
  } else {
    els.bannerCopy.textContent = `Ăn xong và có mặt trước giờ học tại ${building?.name || "lớp"}. Mốc an toàn: ${safe.safeMinutes} phút, gồm đường đi, chờ món và ăn.`;
  }
}

function renderList() {
  const rows = state.result?.restaurants || [];
  els.listMeta.textContent = `Đã loại ${state.result?.excludedByTime || 0} quán không kịp giờ, ${state.result?.excludedByFilter || 0} quán ngoài bộ lọc.`;
  if (!rows.length) {
    els.list.innerHTML = `<div class="empty"><strong>Chưa có quán nào kịp giờ học.</strong><p>Nới khoảng cách, giá hoặc chọn tiết còn dài hơn.</p></div>`;
    return;
  }
  els.list.innerHTML = rows.map((shop) => `
    <article class="card">
      <img src="${shop.image}" alt="Ảnh ${escapeHtml(shop.name)}" />
      <div class="card-body">
        <div class="card-top">
          <div class="tags">
            ${shop.best ? '<span class="best">Gợi ý tốt nhất</span>' : ""}
            <span class="safety ${shop.safety}">${shop.safety === "safe" ? "An toàn" : "Sát giờ"}</span>
            ${crowdTag(shop.crowd)}
          </div>
          <strong class="price">${formatVnd(shop.avgPrice)}</strong>
        </div>
        <h3>${escapeHtml(shop.name)}</h3>
        <div class="meta-row">
          <span>${shop.rating.toFixed(1)} ★ · ${shop.reviewCount} đánh giá</span>
          <span>${shop.distanceMeters} m · ${shop.walkMinutes} phút đi bộ</span>
          <span>Về lớp khoảng ${formatClock(shop.backBy)}</span>
        </div>
        <button class="text-btn link" data-open="${shop.id}" type="button">Xem thực đơn và đánh giá</button>
      </div>
    </article>
  `).join("");
  els.list.querySelectorAll("[data-open]").forEach((button) => {
    button.addEventListener("click", () => openDetail(button.dataset.open));
  });
}

function crowdTag(crowd) {
  if (!crowd) return '<span class="crowd none">Đông đúc: chưa có dữ liệu</span>';
  const key = crowd.level === "Đông" ? "dong" : crowd.level === "Trung bình" ? "trung-binh" : "it";
  return `<span class="crowd ${key}">${crowd.level} · chờ ${crowd.waitMinutes} phút</span>`;
}

async function openDetail(id) {
  const query = new URLSearchParams({
    building: els.building.value,
    nextClassAt: new Date(els.nextClass.value).toISOString()
  });
  const data = await api(`/api/restaurants/${id}?${query}`);
  const shop = data.restaurant;
  els.detail.hidden = false;
  els.detail.innerHTML = `
    <button class="text-btn" id="close-detail" type="button">← Quay lại danh sách</button>
    <div class="hero">
      <img src="${shop.image}" alt="Ảnh ${escapeHtml(shop.name)}" />
      <div>
        <p class="mark">${escapeHtml(shop.category)}</p>
        <h2>${escapeHtml(shop.name)}</h2>
        <p>${escapeHtml(shop.address)}</p>
        <div class="tags">
          <span class="safety ${shop.safety}">${shop.fits ? (shop.safety === "safe" ? "Kịp giờ an toàn" : "Kịp nhưng sát giờ") : "Không kịp giờ học hiện tại"}</span>
          ${crowdTag(shop.crowd)}
        </div>
        <p>${shop.rating.toFixed(1)} ★ · ${shop.reviewCount} lượt · tốc độ phục vụ ${shop.speed ?? "–"}/5 · vệ sinh ${shop.hygiene ?? "–"}/5</p>
        <p>Đi ${shop.walkMinutes} phút, ăn khoảng ${shop.eatMinutes} phút, về lớp lúc ${formatClock(shop.backBy)}.</p>
        <a class="primary" href="${shop.mapsUrl}" target="_blank" rel="noreferrer">Chỉ đường từ nhà học</a>
      </div>
    </div>
    <h3>Thực đơn</h3>
    <div class="menu">
      ${shop.menu.map((item) => `
        <button class="dish" type="button" data-zoom="${item.image}" data-name="${escapeHtml(item.name)}">
          <img src="${item.image}" alt="${escapeHtml(item.name)}" />
          <div>
            <strong>${escapeHtml(item.name)}${item.popular ? " · Phổ biến" : ""}</strong>
            <p>${escapeHtml(item.description)}</p>
            <b>${formatVnd(item.price)}</b>
          </div>
        </button>
      `).join("")}
    </div>
    <h3>Đánh giá của sinh viên</h3>
    <div class="reviews">
      ${shop.reviews.map((review) => `
        <article class="review">
          <strong>${escapeHtml(review.author)}</strong> · ${review.stars} ★
          <p>${escapeHtml(review.text)}</p>
          <p class="muted">Tốc độ ${review.speed}/5 · Vệ sinh ${review.hygiene}/5 · ${formatClock(review.createdAt)}</p>
        </article>
      `).join("") || "<p>Chưa có nhận xét.</p>"}
    </div>
    <form id="review-form" class="stack">
      <h3>Gửi đánh giá nhanh</h3>
      <input name="author" placeholder="Tên hiển thị" required minlength="2" />
      <label>Sao tổng <input name="stars" type="number" min="1" max="5" value="5" required /></label>
      <label>Tốc độ phục vụ <input name="speed" type="number" min="1" max="5" value="4" required /></label>
      <label>Vệ sinh <input name="hygiene" type="number" min="1" max="5" value="4" required /></label>
      <textarea name="text" minlength="5" required placeholder="Nhận xét ngắn về tốc độ hoặc vệ sinh"></textarea>
      <button class="primary" type="submit">Đăng nhận xét</button>
      <p id="review-error" class="muted"></p>
    </form>
  `;
  els.detail.querySelector("#close-detail").addEventListener("click", () => {
    els.detail.hidden = true;
    els.detail.innerHTML = "";
  });
  els.detail.querySelectorAll("[data-zoom]").forEach((button) => {
    button.addEventListener("click", () => {
      els.lightboxImg.src = button.dataset.zoom;
      els.lightboxImg.alt = button.dataset.name;
      els.lightbox.hidden = false;
    });
  });
  els.detail.querySelector("#review-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const body = Object.fromEntries(new FormData(form).entries());
    body.stars = Number(body.stars);
    body.speed = Number(body.speed);
    body.hygiene = Number(body.hygiene);
    const response = await fetch(`/api/restaurants/${id}/reviews`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const payload = await response.json();
    if (!response.ok) {
      els.detail.querySelector("#review-error").textContent = payload.error || "Không gửi được.";
      return;
    }
    await refreshList();
    await openDetail(id);
  });
  els.detail.scrollIntoView({ behavior: "smooth", block: "start" });
}

function closeZoom() {
  els.lightbox.hidden = true;
  els.lightboxImg.src = "";
}

async function openJoin(code) {
  els.join.hidden = false;
  let preview;
  try {
    preview = await api(`/api/groups/${code}`);
  } catch {
    els.join.innerHTML = `<h2>Link mời không còn hiệu lực</h2><p>Nhờ bạn gửi lại đường dẫn.</p>`;
    return;
  }
  els.join.innerHTML = `
    <p class="mark">Bước 2 / 2 · không cần cài app</p>
    <h2>Vào nhóm ${escapeHtml(preview.name)}</h2>
    <p>Khung ăn ${escapeHtml(preview.lunchStart)}–${escapeHtml(preview.lunchEnd)}. ${preview.members.length} người đã trong phòng.</p>
    <form id="join-form" class="stack">
      <label>Tên hiển thị <input name="displayName" required minlength="2" placeholder="Ví dụ: Phong" /></label>
      <button class="primary" type="submit">Vào phòng</button>
    </form>
  `;
  els.join.querySelector("#join-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const displayName = new FormData(event.currentTarget).get("displayName");
    const payload = await api(`/api/groups/${code}/join`, { method: "POST", body: { displayName } });
    remember(payload, payload.member.id);
    els.join.hidden = true;
    await switchMode("group");
    listen(payload.code);
  });
}

function renderGroup() {
  const group = state.session.group;
  if (!group) {
    els.groupPanel.hidden = state.mode !== "group";
    els.groupPanel.innerHTML = `
      <h2>Tạo nhóm chọn quán</h2>
      <form id="create-group" class="stack">
        <label>Tên nhóm <input name="name" required minlength="2" placeholder="Nhóm ăn trưa D9" /></label>
        <label>Tên của bạn <input name="hostName" required minlength="2" /></label>
        <div class="row">
          <label>Bắt đầu <input name="lunchStart" type="time" value="11:30" required /></label>
          <label>Xong trước <input name="lunchEnd" type="time" value="13:00" required /></label>
        </div>
        <button class="primary" type="submit">Tạo link mời</button>
      </form>
      <div id="demo-groups" class="demo-groups"></div>
    `;
    els.groupPanel.querySelector("#create-group").addEventListener("submit", async (event) => {
      event.preventDefault();
      const body = Object.fromEntries(new FormData(event.currentTarget).entries());
      body.buildingId = els.building.value;
      const payload = await api("/api/groups", { method: "POST", body });
      remember(payload, payload.member.id);
      await switchMode("group");
      listen(payload.code);
    });
    api("/api/groups/demo").then(({ groups }) => {
      const target = els.groupPanel.querySelector("#demo-groups");
      if (!target || !groups.length) return;
      target.innerHTML = `
        <div class="demo-group-heading"><div><p class="mark">Dữ liệu minh họa</p><h3>Thử phòng bình chọn</h3></div><span>${groups.length} phòng</span></div>
        <div class="demo-group-list">
          ${groups.map((item) => `
            <article class="demo-group-card">
              <div><strong>${escapeHtml(item.name)}</strong><small>Mã ${escapeHtml(item.code)} · ${item.members.length} thành viên · ${item.votes.length} lượt chọn</small></div>
              <button class="ghost demo-join" type="button" data-demo-code="${escapeHtml(item.code)}">${item.status === "confirmed" ? "Xem kết quả" : "Vào phòng"}</button>
            </article>
          `).join("")}
        </div>
      `;
      target.querySelectorAll("[data-demo-code]").forEach((button) => button.addEventListener("click", () => openJoin(button.dataset.demoCode)));
    }).catch(() => {});
    return;
  }
  const maxVotes = Math.max(1, ...group.tally.map((row) => row.votes));
  const mine = group.votes.find((vote) => vote.memberId === state.session.memberId);
  const isHost = group.hostId === state.session.memberId;
  const options = state.result?.restaurants || [];
  els.groupPanel.hidden = false;
  els.groupPanel.innerHTML = `
    <div class="row" style="justify-content:space-between">
      <h2>${escapeHtml(group.name)}</h2>
      <button class="text-btn" id="to-personal" type="button">Chuyển tìm quán cá nhân</button>
    </div>
    <p>Khung giờ ${escapeHtml(group.lunchStart)}–${escapeHtml(group.lunchEnd)} · mã ${escapeHtml(group.code)}</p>
    <div class="row">
      <button class="ghost" id="copy-link" type="button" style="color:var(--ink);border-color:var(--line)">Sao chép link mời</button>
      <span class="muted">Mở trực tiếp trên trình duyệt, không cần đăng nhập.</span>
    </div>
    <h3>Thành viên</h3>
    <div class="members">${group.members.map((member) => `<span>${escapeHtml(member.name)}${member.id === group.hostId ? " · trưởng nhóm" : ""}</span>`).join("")}</div>
    ${group.status === "confirmed" && group.winner ? `
      <h3>Đã chốt quán</h3>
      <article class="review">
        <strong>${escapeHtml(group.winner.name)}</strong>
        <p>${escapeHtml(group.winner.address)}</p>
        <a class="primary" href="${group.winner.mapsUrl}" target="_blank" rel="noreferrer">Chỉ đường</a>
      </article>
    ` : `
      <h3>Bình chọn</h3>
      <form id="vote-form" class="check-list">
        ${options.map((shop) => `
          <label><input type="checkbox" name="restaurantIds" value="${shop.id}" ${mine?.restaurantIds?.includes(shop.id) ? "checked" : ""}/> ${escapeHtml(shop.name)}</label>
        `).join("") || "<p>Chưa có quán kịp giờ để bỏ phiếu.</p>"}
        <button class="primary" type="submit">Gửi phiếu</button>
      </form>
      <h3>Kết quả</h3>
      <div class="bars">
        ${group.tally.map((row) => `
          <div>
            <div class="row" style="justify-content:space-between"><span>${escapeHtml(row.name)}</span><span>${row.votes} phiếu</span></div>
            <div class="bar"><span style="width:${(row.votes / maxVotes) * 100}%"></span></div>
          </div>
        `).join("") || "<p>Chưa có phiếu.</p>"}
      </div>
      ${isHost ? '<button class="primary" id="confirm" type="button">Chốt quán</button>' : "<p class=\"muted\">Trưởng nhóm sẽ chốt quán khi mọi người bỏ phiếu xong.</p>"}
    `}
    <p id="group-error" class="muted"></p>
  `;
  els.groupPanel.querySelector("#to-personal").addEventListener("click", () => switchMode("personal"));
  els.groupPanel.querySelector("#copy-link").addEventListener("click", async () => {
    const link = `${location.origin}/?join=${group.code}`;
    await navigator.clipboard.writeText(link);
    els.groupPanel.querySelector("#group-error").textContent = `Đã chép ${link}`;
  });
  const voteForm = els.groupPanel.querySelector("#vote-form");
  if (voteForm) {
    voteForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      const restaurantIds = [...new FormData(voteForm).getAll("restaurantIds")];
      try {
        const payload = await api(`/api/groups/${group.code}/votes`, {
          method: "POST",
          body: { memberId: state.session.memberId, restaurantIds }
        });
        remember(payload, state.session.memberId);
        renderGroup();
      } catch (error) {
        els.groupPanel.querySelector("#group-error").textContent = error.message;
      }
    });
  }
  const confirm = els.groupPanel.querySelector("#confirm");
  if (confirm) {
    confirm.addEventListener("click", async () => {
      try {
        const payload = await api(`/api/groups/${group.code}/confirm`, {
          method: "POST",
          body: { memberId: state.session.memberId }
        });
        remember(payload, state.session.memberId);
        renderGroup();
      } catch (error) {
        els.groupPanel.querySelector("#group-error").textContent = error.message;
      }
    });
  }
}

function remember(payload, memberId) {
  state.session = { code: payload.code, memberId, mode: "group", group: payload };
  localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
}

async function refreshGroup() {
  if (!state.session.code) return;
  try {
    const payload = await api(`/api/groups/${state.session.code}`);
    state.session.group = payload;
    localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
    listen(payload.code);
    if (state.mode === "group") renderGroup();
  } catch {
    state.session = {};
    localStorage.removeItem(SESSION_KEY);
  }
}

function listen(code) {
  if (state.stream) state.stream.close();
  state.stream = new EventSource(`/api/groups/${code}/stream`);
  state.stream.addEventListener("group", (event) => {
    const payload = JSON.parse(event.data);
    if (!state.session.memberId) return;
    state.session.group = payload;
    state.session.code = payload.code;
    localStorage.setItem(SESSION_KEY, JSON.stringify(state.session));
    if (state.mode === "group" && !document.activeElement?.closest("#vote-form, #create-group")) renderGroup();
  });
}

async function api(path, options = {}) {
  const response = await fetch(path, {
    method: options.method || "GET",
    headers: options.body ? { "Content-Type": "application/json" } : undefined,
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.error || "Không gọi được API");
  return payload;
}

function suggestClass(now, minLead) {
  const candidates = [];
  for (let day = 0; day < 2; day += 1) {
    for (const period of PERIODS) {
      const [hour, minute] = period.split(":").map(Number);
      const date = new Date(now);
      date.setDate(date.getDate() + day);
      date.setHours(hour, minute, 0, 0);
      if ((date - now) / 60000 >= minLead) candidates.push(date);
    }
  }
  candidates.sort((a, b) => a - b);
  return candidates[0] || new Date(now.getTime() + 90 * 60000);
}

function toLocalInput(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function formatDuration(ms) {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  if (hours > 0) return `${hours} giờ ${String(minutes).padStart(2, "0")} phút`;
  return `${minutes} phút ${String(seconds).padStart(2, "0")} giây`;
}

function formatClock(iso) {
  return new Intl.DateTimeFormat("vi-VN", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
}

function formatVnd(value) {
  return new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND", maximumFractionDigits: 0 }).format(value);
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]));
}

function loadJson(key, fallback) {
  try {
    return JSON.parse(localStorage.getItem(key)) || fallback;
  } catch {
    return fallback;
  }
}
