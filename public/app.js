const PERIODS = ["06:45", "07:35", "08:30", "09:20", "10:15", "11:05", "12:30", "13:20", "14:15", "15:05", "16:00", "16:50"];
const FILTER_KEY = "team-b-filters";
const CLASS_KEY = "team-b-class";
const SESSION_KEY = "team-b-session";
const THEME_KEY = "team-b-theme";
const LANG_KEY = "team-b-lang";
const GUIDE_KEY = "team-b-guide-seen";

const I18N = {
  vi: {
    nav_explore: "Tìm quán",
    nav_group: "Nhóm ăn",
    nav_account: "Cá nhân",
    list_title: "Quán gợi ý quanh bạn",
    search_ph: "Tìm quán ăn, món ăn hoặc địa điểm...",
    btn_filters: "Bộ lọc",
    btn_suggest: "Gợi ý tiết"
  },
  en: {
    nav_explore: "Explore",
    nav_group: "Group Lunch",
    nav_account: "Profile",
    list_title: "Recommended spots nearby",
    search_ph: "Search restaurants, dishes, or streets...",
    btn_filters: "Filters",
    btn_suggest: "Next gap"
  }
};

const $ = (sel) => document.querySelector(sel);

const els = {
  building: $("#building"),
  nextClass: $("#next-class"),
  countdown: $("#countdown"),
  bannerCopy: $("#banner-copy"),
  searchInput: $("#search-input"),
  distance: $("#distance"),
  distanceLabel: $("#distance-label"),
  price: $("#price"),
  priceLabel: $("#price-label"),
  rating: $("#rating"),
  minutes: $("#minutes"),
  minutesLabel: $("#minutes-label"),
  sort: $("#sort"),
  filterHint: $("#filter-hint"),
  list: $("#list"),
  listMeta: $("#list-meta"),
  groupPanel: $("#group-panel"),
  accountPanel: $("#account-panel"),
  detail: $("#detail"),
  statusModal: $("#status-modal"),
  authModal: $("#auth-modal"),
  forgotModal: $("#forgot-modal"),
  guideModal: $("#guide-modal"),
  join: $("#join"),
  lightbox: $("#lightbox"),
  lightboxImg: $("#lightbox-img"),
  authBtn: $("#auth-btn"),
  userAvatar: $("#user-avatar"),
  userLabel: $("#user-label"),
  toast: $("#toast"),
  splash: $("#app-splash"),
  topbar: $(".topbar"),
  appMain: $(".app-main"),
  bottomNav: $(".bottom-nav"),
  viewExplore: $("#view-explore"),
  viewGroup: $("#view-group"),
  viewAccount: $("#view-account"),
  viewLanding: $("#view-landing"),
  contextCard: $(".context-card"),
  filtersPanel: $("#filters-panel")
};

const state = {
  user: null,
  buildings: [],
  tab: "explore",
  chip: "all",
  search: "",
  result: null,
  session: loadJson(SESSION_KEY, {}),
  theme: localStorage.getItem(THEME_KEY) || "light",
  lang: localStorage.getItem(LANG_KEY) || "vi",
  groupGuideCollapsed: false,
  stream: null
};

init();

async function init() {
  applyTheme(state.theme);
  applyLanguage(state.lang);
  const savedFilters = loadJson(FILTER_KEY, null);
  const savedClass = loadJson(CLASS_KEY, null);
  if (savedFilters) {
    els.distance.value = savedFilters.maxDistanceM;
    els.price.value = savedFilters.maxPrice;
    els.rating.value = String(savedFilters.minRating);
    els.minutes.value = savedFilters.maxTotalMinutes;
    els.sort.value = savedFilters.sort;
  }

  try {
    const [meData, buildingData] = await Promise.all([
      api("/api/auth/me").catch(() => ({ user: null })),
      api("/api/buildings").catch(() => ({ buildings: [] }))
    ]);

    state.user = meData.user || null;
    renderAuthUI();
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }

    state.buildings = buildingData.buildings || [];
    els.building.innerHTML = state.buildings.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join("");
    if (savedClass?.building) els.building.value = savedClass.building;
    const savedTime = savedClass?.nextClassAt ? Date.parse(savedClass.nextClassAt) : NaN;
    els.nextClass.value = Number.isFinite(savedTime) && savedTime > Date.now() + 35 * 60000
      ? savedClass.nextClassAt
      : toLocalInput(suggestClass(new Date(), 1));

    paintFilterLabels();
    bind();

    const joinCode = new URLSearchParams(location.search).get("join");
    if (state.user) {
      showLanding(false);
      if (joinCode) {
        switchTab("group");
        await openJoin(joinCode);
      } else if (state.session.code && state.session.memberId) {
        switchTab("explore");
        await refresh().catch(() => {});
        await loadGroup(state.session.code);
      } else {
        switchTab("explore");
        await refresh().catch(() => {});
      }
    } else {
      showLanding(true);
      await refresh().catch(() => {});
      if (meData.expired) {
        showToast("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      } else if (joinCode) {
        showToast("Đăng nhập để tham gia phòng nhóm ăn trưa.");
      }
    }
  } finally {
    els.splash.hidden = true;
    els.topbar.hidden = false;
    els.appMain.hidden = false;
    els.bottomNav.hidden = false;
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
  }
  if (state.user && !localStorage.getItem(GUIDE_KEY)) {
    openGuideModal();
    localStorage.setItem(GUIDE_KEY, "1");
  }

  setInterval(updateCountdown, 1000);
  setInterval(() => {
    if (state.tab === "explore" && !document.hidden) refresh();
    if (state.tab === "group" && state.session.code && !document.hidden) syncGroupRoom();
  }, 2500);
  window.addEventListener("online", () => {
    if (state.tab === "group" && state.session.code) syncGroupRoom();
  });
}

function bind() {
  $("#nav-explore-desktop").onclick = () => switchTab("explore");
  $("#nav-group-desktop").onclick = () => switchTab("group");
  $("#nav-account-desktop").onclick = () => switchTab("account");
  $("#nav-explore-mobile").onclick = () => switchTab("explore");
  $("#nav-group-mobile").onclick = () => switchTab("group");
  $("#nav-account-mobile").onclick = () => switchTab("account");
  $("#help-btn").onclick = () => openGuideModal();

  els.authBtn.onclick = () => {
    if (state.user) switchTab("account");
    else showLanding(true);
  };

  let landingMode = "login";
  const setLandingMode = (mode) => {
    landingMode = mode;
    $("#landing-tab-login").classList.toggle("active", mode === "login");
    $("#landing-tab-register").classList.toggle("active", mode === "register");
    $("#landing-email-wrap").hidden = mode === "login";
    $("#landing-email").required = mode === "register";
    $("#auth-meta-row").hidden = mode === "register";
    $("#landing-password").autocomplete = mode === "login" ? "current-password" : "new-password";
    $("#landing-auth-submit").textContent = mode === "login" ? "Đăng nhập" : "Tạo tài khoản";
    $("#landing-switch-text").textContent = mode === "login" ? "Chưa có tài khoản? Đăng ký" : "Đã có tài khoản? Đăng nhập";
    clearLandingErrors();
  };
  const clearLandingErrors = () => {
    ["#err-email", "#err-username", "#err-password", "#err-form"].forEach((id) => {
      const el = $(id);
      el.textContent = "";
      el.hidden = true;
    });
  };
  const showFieldError = (id, msg) => {
    const el = $(id);
    el.textContent = msg;
    el.hidden = false;
  };

  $("#landing-tab-login").onclick = () => setLandingMode("login");
  $("#landing-tab-register").onclick = () => setLandingMode("register");
  $("#landing-switch-mode").onclick = () => setLandingMode(landingMode === "login" ? "register" : "login");

  $("#toggle-password").onclick = () => {
    const input = $("#landing-password");
    const isHidden = input.type === "password";
    input.type = isHidden ? "text" : "password";
    $("#toggle-password").innerHTML = `<i data-lucide="${isHidden ? "eye-off" : "eye"}" class="icon-sm"></i>`;
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
  };

  $("#forgot-password-btn").onclick = () => openForgotPasswordModal();

  $("#landing-auth-form").onsubmit = async (e) => {
    e.preventDefault();
    clearLandingErrors();
    const submitBtn = $("#landing-auth-submit");
    if (submitBtn.disabled) return;

    const email = $("#landing-email").value.trim().toLowerCase();
    const username = $("#landing-username").value.trim();
    const password = $("#landing-password").value;

    if (landingMode === "register" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showFieldError("#err-email", "Vui lòng nhập email hợp lệ.");
    }
    if (username.includes("@") || !/^[a-z0-9_]{3,24}$/i.test(username)) {
      return showFieldError("#err-username", "Tên đăng nhập 3–24 ký tự (chữ, số, _), không dùng email.");
    }
    if (password.length < 6) {
      return showFieldError("#err-password", "Mật khẩu tối thiểu 6 ký tự.");
    }

    submitBtn.disabled = true;
    const prevLabel = submitBtn.textContent;
    submitBtn.textContent = "Đang xử lý...";
    try {
      const endpoint = landingMode === "login" ? "/api/auth/login" : "/api/auth/register";
      const payload = landingMode === "login"
        ? { username, password }
        : { email, username, password };
      const res = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
      state.user = res.user;
      renderAuthUI();
      showLanding(false);
      const joinCode = new URLSearchParams(location.search).get("join");
      if (joinCode) {
        switchTab("group");
        await openJoin(joinCode);
      } else {
        switchTab("explore");
      }
      showToast(`Xin chào ${state.user.displayName}!`);
      if (!localStorage.getItem(GUIDE_KEY)) {
        openGuideModal();
        localStorage.setItem(GUIDE_KEY, "1");
      }
    } catch (err) {
      if (err.field === "email") showFieldError("#err-email", err.message);
      else if (err.field === "username") showFieldError("#err-username", err.message);
      else if (err.field === "password") showFieldError("#err-password", err.message);
      else showFieldError("#err-form", err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevLabel;
    }
  };
  $("#landing-guest-btn").onclick = () => {
    showLanding(false);
    switchTab("explore");
  };
  $("#landing-cta-explore").onclick = () => {
    showLanding(false);
    switchTab("explore");
  };
  $("#landing-cta-group").onclick = () => {
    if (!state.user) {
      showToast("Vui lòng đăng nhập để tạo hoặc tham gia nhóm ăn.");
      $("#landing-username").focus();
      return;
    }
    showLanding(false);
    switchTab("group");
  };

  $("#open-filters").onclick = () => (els.filtersPanel.hidden = false);
  $("#close-filters").onclick = () => (els.filtersPanel.hidden = true);
  $("#filters-backdrop").onclick = () => (els.filtersPanel.hidden = true);

  $("#refresh-live").onclick = () => {
    refresh();
    showToast("Đã cập nhật tình hình quán mới nhất");
  };

  els.searchInput.oninput = () => {
    state.search = els.searchInput.value.trim().toLowerCase();
    renderList();
  };

  document.querySelectorAll(".chip").forEach((btn) => {
    btn.onclick = () => {
      document.querySelectorAll(".chip").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.chip = btn.dataset.chip;
      renderList();
    };
  });

  [els.building, els.nextClass, els.distance, els.price, els.rating, els.minutes, els.sort].forEach((el) => {
    el.onchange = () => {
      paintFilterLabels();
      savePreferences();
      refresh();
    };
  });

  $("#use-next-gap").onclick = () => {
    els.nextClass.value = toLocalInput(suggestClass(new Date(), 1));
    savePreferences();
    refresh();
  };

  $(".lightbox-close").onclick = () => els.lightbox.close();
}

function showLanding(show) {
  els.viewLanding.hidden = !show;
  els.contextCard.hidden = show;
  if (show) {
    els.viewExplore.hidden = true;
    els.viewGroup.hidden = true;
    els.viewAccount.hidden = true;
  }
}

function switchTab(tab) {
  if ((tab === "group" || tab === "account") && !state.user) {
    showToast("Vui lòng đăng nhập để sử dụng tính năng này.");
    openAuthModal("login", () => switchTab(tab));
    return;
  }
  showLanding(false);
  state.tab = tab;
  els.viewExplore.hidden = tab !== "explore";
  els.viewGroup.hidden = tab !== "group";
  els.viewAccount.hidden = tab !== "account";

  $("#nav-explore-desktop").classList.toggle("active", tab === "explore");
  $("#nav-group-desktop").classList.toggle("active", tab === "group");
  $("#nav-account-desktop").classList.toggle("active", tab === "account");
  $("#nav-explore-mobile").classList.toggle("active", tab === "explore");
  $("#nav-group-mobile").classList.toggle("active", tab === "group");
  $("#nav-account-mobile").classList.toggle("active", tab === "account");

  if (tab === "explore" && !state.result) refresh().catch(() => {});
  if (tab === "group") {
    state.groupGuideCollapsed = false;
    renderGroupPanel();
  }
  if (tab === "account") renderAccountPanel();
}

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function renderAuthUI() {
  if (state.user) {
    els.userAvatar.textContent = state.user.displayName.slice(0, 1).toUpperCase();
    els.userAvatar.style.background = state.user.avatarColor || "#059669";
    els.userLabel.textContent = state.user.displayName;
  } else {
    els.userAvatar.innerHTML = `<i data-lucide="user-round" class="icon-xs"></i>`;
    els.userAvatar.style.background = "#64748b";
    els.userLabel.textContent = "Đăng nhập";
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
  }
  if (state.tab === "account") renderAccountPanel();
}

async function refresh() {
  const params = new URLSearchParams({
    building: els.building.value || "D9",
    nextClassAt: new Date(els.nextClass.value).toISOString(),
    maxDistanceM: els.distance.value,
    maxPrice: els.price.value,
    minRating: els.rating.value,
    maxTotalMinutes: els.minutes.value,
    sort: els.sort.value
  });
  state.result = await api(`/api/restaurants?${params}`);
  updateCountdown();
  renderList();
}

function updateCountdown() {
  if (!state.result) return;
  const target = new Date(state.result.window.nextClassAt).getTime();
  const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  els.countdown.textContent = h > 0 ? `${h}h${String(m).padStart(2, "0")}` : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  els.bannerCopy.textContent = `Còn ${state.result.window.safeMinutes} phút ăn an toàn trước giờ vào lớp tại ${state.result.building.name}.`;
}

function renderList() {
  if (!state.result) return;
  let shops = [...state.result.restaurants];

  if (state.search) {
    shops = shops.filter((s) =>
      `${s.name} ${s.category} ${s.address}`.toLowerCase().includes(state.search)
    );
  }
  if (state.chip === "fits") shops = shops.filter((s) => s.fits);
  if (state.chip === "quiet") shops = shops.filter((s) => s.crowd?.level === "Vắng" || s.crowd?.level === "Ít");
  if (state.chip === "cheap") shops = shops.filter((s) => s.avgPrice <= 35000);
  if (state.chip === "near") shops.sort((a, b) => a.distanceMeters - b.distanceMeters);

  els.listMeta.textContent = `${shops.length} quán phù hợp`;
  if (!shops.length) {
    els.list.innerHTML = `
      <div class="panel-card">
        <p style="margin:0 0 10px">Không tìm thấy quán phù hợp với khung giờ hoặc bộ lọc hiện tại.</p>
        <button type="button" class="btn-primary" id="empty-reset-btn">Gợi ý tiết & Xem tất cả quán</button>
      </div>
    `;
    $("#empty-reset-btn").onclick = () => {
      state.chip = "all";
      state.search = "";
      els.searchInput.value = "";
      document.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b.dataset.chip === "all"));
      els.nextClass.value = toLocalInput(suggestClass(new Date(), 1));
      savePreferences();
      refresh();
    };
    return;
  }

  els.list.innerHTML = shops.map((shop) => {
    const safetyClass = shop.safety;
    const safetyLabel = shop.fits ? `Kịp giờ (${shop.totalMinutes}p)` : `Có thể trễ (${shop.totalMinutes}p)`;
    const crowd = shop.crowd;
    const crowdClass = crowd ? crowdBadgeClass(crowd.level) : "";
    const crowdText = crowd
      ? `${crowd.isLive ? "Live · " : ""}${crowd.level} (~${crowd.waitMinutes}p)${crowd.isLive && crowd.updatedAt ? ` · ${timeAgo(crowd.updatedAt)}` : ""}`
      : "Chưa rõ độ đông";

    return `
      <article class="card">
        <div class="card-media">
          <img src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" loading="lazy" />
          <div class="card-badges">
            <span class="badge ${safetyClass}"><i data-lucide="clock" class="icon-xs"></i> ${safetyLabel}</span>
            ${crowd ? `<span class="badge ${crowdClass}">${escapeHtml(crowdText)}</span>` : ""}
          </div>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title">${escapeHtml(shop.name)}</h3>
            <span class="card-rating"><i data-lucide="star" class="icon-xs"></i> ${shop.rating} (${shop.reviewCount})</span>
          </div>
          <p class="card-sub"><i data-lucide="map-pin" class="icon-xs"></i> ${escapeHtml(shop.category)} · ${escapeHtml(shop.address)}</p>
          <div class="card-stats">
            <span class="stat-pill"><i data-lucide="navigation" class="icon-xs"></i> ${shop.distanceMeters}m (${shop.walkMinutes}p)</span>
            <span class="stat-pill"><i data-lucide="wallet" class="icon-xs"></i> ~${formatPrice(shop.avgPrice)}</span>
          </div>
          ${crowd?.isLive && crowd.note ? `<div class="live-note-box"><strong>${escapeHtml(crowd.updatedBy)}:</strong> "${escapeHtml(crowd.note)}"</div>` : ""}
          <div class="card-actions">
            <button type="button" class="btn-secondary" data-detail="${shop.id}">Chi tiết</button>
            <button type="button" class="btn-primary" data-status="${shop.id}"><i data-lucide="activity" class="icon-sm"></i> Báo tình hình</button>
          </div>
        </div>
      </article>
    `;
  }).join("");

  renderIcons();

  els.list.querySelectorAll("[data-detail]").forEach((btn) => {
    btn.onclick = () => openDetail(btn.dataset.detail);
  });
  els.list.querySelectorAll("[data-status]").forEach((btn) => {
    btn.onclick = () => openStatusModal(btn.dataset.status);
  });
}

function timeAgo(iso) {
  if (!iso) return "";
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return "vừa xong";
  if (mins < 60) return `${mins}p trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}g trước`;
  return `${Math.floor(hrs / 24)} ngày trước`;
}

function crowdBadgeClass(level) {
  if (level === "Vắng" || level === "Ít") return "live-quiet";
  if (level === "Vừa" || level === "Trung bình") return "live-medium";
  if (level === "Hết bàn") return "live-full";
  return "live-busy";
}

function openStatusModal(restaurantId) {
  if (!state.user) {
    showToast("Đăng nhập để cập nhật tình hình quán realtime");
    openAuthModal("login", () => openStatusModal(restaurantId));
    return;
  }
  const shop = state.result?.restaurants.find((r) => r.id === restaurantId);
  if (!shop) return;

  const presets = { "Vắng": 2, "Vừa": 6, "Đông": 12, "Hết bàn": 25 };
  const notePresets = ["Còn nhiều bàn trống", "Lên món nhanh", "Đang xếp hàng nhẹ", "Sắp hết món"];
  let selectedLevel = "Vừa";

  els.statusModal.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow"><span class="live-dot"></span> Cập nhật tình hình realtime</p>
          <h3>${escapeHtml(shop.name)}</h3>
        </div>
        <button type="button" class="icon-btn" id="close-status"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <form id="status-form" class="form-stack">
        <div class="crowd-grid">
          ${[
            ["Vắng", "Ít khách, vào ăn ngay"],
            ["Vừa", "Còn bàn, chờ ngắn"],
            ["Đông", "Khá đông, chờ lâu hơn"],
            ["Hết bàn", "Quán kín chỗ"]
          ].map(([lvl, desc]) => `
            <button type="button" class="crowd-option ${lvl === selectedLevel ? "selected" : ""}" data-lvl="${lvl}">
              <span style="display:block">${lvl}</span>
              <span style="font-size:11px;font-weight:400;color:var(--muted)">${desc}</span>
            </button>
          `).join("")}
        </div>
        <div class="input-field">
          <label for="status-wait">Thời gian chờ ước tính (phút)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
            ${[0, 5, 10, 15, 25].map((m) => `<button type="button" class="chip wait-chip" data-wait="${m}">${m}p</button>`).join("")}
          </div>
          <input type="number" id="status-wait" min="0" max="120" value="6" required />
        </div>
        <div class="input-field">
          <label for="status-note">Ghi chú nhanh (tuỳ chọn)</label>
          <div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:4px">
            ${notePresets.map((t) => `<button type="button" class="chip note-chip" data-note="${escapeHtml(t)}">${escapeHtml(t)}</button>`).join("")}
          </div>
          <input type="text" id="status-note" maxlength="140" placeholder="VD: Còn 3 bàn trống, lên món nhanh..." />
        </div>
        <button type="submit" class="btn-primary btn-lg" id="status-submit-btn">Gửi cập nhật ngay</button>
      </form>
    </div>
  `;
  els.statusModal.showModal();
  renderIcons();
  $("#close-status").onclick = () => els.statusModal.close();
  els.statusModal.querySelectorAll(".crowd-option").forEach((btn) => {
    btn.onclick = () => {
      selectedLevel = btn.dataset.lvl;
      els.statusModal.querySelectorAll(".crowd-option").forEach((b) => b.classList.toggle("selected", b === btn));
      $("#status-wait").value = presets[selectedLevel] ?? 5;
    };
  });
  els.statusModal.querySelectorAll(".wait-chip").forEach((btn) => {
    btn.onclick = () => ($("#status-wait").value = btn.dataset.wait);
  });
  els.statusModal.querySelectorAll(".note-chip").forEach((btn) => {
    btn.onclick = () => ($("#status-note").value = btn.dataset.note);
  });
  $("#status-form").onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = $("#status-submit-btn");
    if (submitBtn.disabled) return;
    submitBtn.disabled = true;
    const prevText = submitBtn.textContent;
    submitBtn.textContent = "Đang gửi...";
    try {
      await api(`/api/restaurants/${restaurantId}/status`, {
        method: "POST",
        body: JSON.stringify({
          crowdLevel: selectedLevel,
          waitMinutes: Number($("#status-wait").value),
          note: $("#status-note").value.trim()
        })
      });
      els.statusModal.close();
      showToast("Đã cập nhật tình hình quán!");
      await refresh();
    } catch (err) {
      showToast(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText;
    }
  };
}

async function openDetail(id) {
  const params = new URLSearchParams({
    building: els.building.value || "D9",
    nextClassAt: new Date(els.nextClass.value).toISOString()
  });
  const data = await api(`/api/restaurants/${id}?${params}`);
  const shop = data.restaurant;

  els.detail.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow">${escapeHtml(shop.category)}</p>
          <h3>${escapeHtml(shop.name)}</h3>
          <p class="card-sub">${escapeHtml(shop.address)}</p>
        </div>
        <button type="button" class="icon-btn" id="close-detail"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <div class="card-actions" style="margin-bottom:12px">
        <a class="btn-secondary" href="${escapeHtml(shop.mapsUrl)}" target="_blank" rel="noopener" style="text-align:center;text-decoration:none"><i data-lucide="map-pin" class="icon-sm"></i> Chỉ đường</a>
        <button type="button" class="btn-primary" id="detail-report-status"><i data-lucide="activity" class="icon-sm"></i> Báo tình hình</button>
      </div>
      <h4>Tình hình quán gần đây (Live)</h4>
      <div class="review-list" style="margin-bottom:14px">
        ${shop.statusUpdates?.length ? shop.statusUpdates.slice(0, 5).map((u) => `
          <div class="review-item" style="flex-direction:column;align-items:flex-start;gap:4px">
            <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${escapeHtml(u.userName)}</strong>
              <span class="badge ${crowdBadgeClass(u.crowdLevel)}">${escapeHtml(u.crowdLevel)} · ~${u.waitMinutes}p · ${timeAgo(u.createdAt)}</span>
            </div>
            ${u.note ? `<span class="card-sub">${escapeHtml(u.note)}</span>` : ""}
          </div>
        `).join("") : `<p class="card-sub">Chưa có cập nhật trực tiếp nào gần đây.</p>`}
      </div>
      <h4>Thực đơn tiêu biểu</h4>
      <div class="menu-list">
        ${shop.menu.map((m) => `
          <div class="menu-item">
            <div style="display:flex;align-items:center;gap:10px">
              <img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.name)}" />
              <span>${escapeHtml(m.name)}</span>
            </div>
            <strong>${formatPrice(m.price)}</strong>
          </div>
        `).join("")}
      </div>
      <h4 id="detail-review-count">Đánh giá gần đây (${shop.reviews.length})</h4>
      <div class="review-list" id="detail-reviews">
        ${shop.reviews.slice(0, 8).map((r) => `
          <div class="review-item" style="flex-direction:column;align-items:flex-start;gap:4px">
            <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${escapeHtml(r.author)}</strong>
              <span class="card-sub"><i data-lucide="star" class="icon-xs"></i> ${r.stars} · Tốc độ ${r.speed}/5 · Vệ sinh ${r.hygiene}/5</span>
            </div>
            <span class="card-sub">${escapeHtml(r.text)}</span>
          </div>
        `).join("")}
      </div>
      <form id="review-form" class="form-stack" style="margin-top:12px;padding-top:12px;border-top:1px solid var(--border)">
        <h4 style="margin:0">Viết đánh giá của bạn</h4>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:8px">
          <label class="input-field">Sao <select id="rv-stars"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
          <label class="input-field">Tốc độ <select id="rv-speed"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
          <label class="input-field">Vệ sinh <select id="rv-hygiene"><option value="5">5</option><option value="4">4</option><option value="3">3</option><option value="2">2</option><option value="1">1</option></select></label>
        </div>
        <div class="input-field">
          <input type="text" id="rv-text" minlength="5" placeholder="Nhận xét ngắn (tối thiểu 5 ký tự)..." required />
        </div>
        <button type="submit" class="btn-primary" id="rv-submit-btn">Gửi đánh giá</button>
      </form>
    </div>
  `;
  if (!els.detail.open) els.detail.showModal();
  renderIcons();
  $("#close-detail").onclick = () => els.detail.close();
  $("#detail-report-status").onclick = () => {
    els.detail.close();
    openStatusModal(shop.id);
  };
  $("#review-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) {
      els.detail.close();
      showToast("Vui lòng đăng nhập để gửi đánh giá.");
      openAuthModal("login", () => openDetail(shop.id));
      return;
    }
    const submitBtn = $("#rv-submit-btn");
    if (submitBtn.disabled) return;
    submitBtn.disabled = true;
    const prevText = submitBtn.textContent;
    submitBtn.textContent = "Đang gửi...";
    try {
      const res = await api(`/api/restaurants/${shop.id}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          stars: Number($("#rv-stars").value),
          speed: Number($("#rv-speed").value),
          hygiene: Number($("#rv-hygiene").value),
          text: $("#rv-text").value.trim()
        })
      });
      if (res.review) {
        shop.reviews.unshift(res.review);
        $("#detail-review-count").textContent = `Đánh giá gần đây (${shop.reviews.length})`;
        $("#detail-reviews").innerHTML = shop.reviews.slice(0, 8).map((r) => `
          <div class="review-item" style="flex-direction:column;align-items:flex-start;gap:4px">
            <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${escapeHtml(r.author)}</strong>
              <span class="card-sub"><i data-lucide="star" class="icon-xs"></i> ${r.stars} · Tốc độ ${r.speed}/5 · Vệ sinh ${r.hygiene}/5</span>
            </div>
            <span class="card-sub">${escapeHtml(r.text)}</span>
          </div>
        `).join("");
        renderIcons();
      }
      $("#rv-text").value = "";
      showToast("Cảm ơn bạn đã gửi đánh giá!");
      refresh().catch(() => {});
    } catch (err) {
      showToast(err.message);
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = prevText;
    }
  };
}

function openForgotPasswordModal() {
  els.forgotModal.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <h3>Khôi phục mật khẩu</h3>
        <button type="button" class="icon-btn" id="close-forgot"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <form id="forgot-form" class="form-stack">
        <div class="input-field">
          <label for="forgot-email">Email đã đăng ký</label>
          <input type="email" id="forgot-email" placeholder="Nhập email của bạn" required />
        </div>
        <button type="submit" class="btn-primary">Gửi yêu cầu khôi phục</button>
      </form>
      <div id="forgot-msg" class="card-sub" style="margin-top:10px"></div>
    </div>
  `;
  els.forgotModal.showModal();
  renderIcons();
  $("#close-forgot").onclick = () => els.forgotModal.close();
  $("#forgot-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api("/api/auth/forgot-password", {
        method: "POST",
        body: JSON.stringify({ email: $("#forgot-email").value.trim() })
      });
      $("#forgot-msg").textContent = res.message;
    } catch (err) {
      $("#forgot-msg").textContent = err.message;
    }
  };
}

function openAuthModal(defaultTab = "login", onSuccess = null) {
  let mode = defaultTab;
  const render = () => {
    els.authModal.innerHTML = `
      <div class="modal-content">
        <div class="modal-head">
          <h3>${mode === "login" ? "Đăng nhập" : "Đăng ký tài khoản"}</h3>
          <button type="button" class="icon-btn" id="close-auth"><i data-lucide="x" class="icon-sm"></i></button>
        </div>
        <div class="auth-tabs">
          <button type="button" class="auth-tab ${mode === "login" ? "active" : ""}" id="tab-login">Đăng nhập</button>
          <button type="button" class="auth-tab ${mode === "register" ? "active" : ""}" id="tab-register">Đăng ký</button>
        </div>
        <form id="auth-form" class="form-stack" novalidate>
          ${mode === "register" ? `
            <div class="input-field">
              <label for="auth-email">Email</label>
              <input type="email" id="auth-email" placeholder="Nhập email của bạn" required />
            </div>
          ` : ""}
          <div class="input-field">
            <label for="auth-username">Tên đăng nhập</label>
            <input type="text" id="auth-username" placeholder="Nhập tên đăng nhập" required />
          </div>
          <div class="input-field">
            <label for="auth-password">Mật khẩu</label>
            <div class="password-wrap">
              <input type="password" id="auth-password" placeholder="Nhập mật khẩu" required />
              <button type="button" class="password-toggle" id="modal-toggle-pw" aria-label="Hiện hoặc ẩn mật khẩu">
                <i data-lucide="eye" class="icon-sm"></i>
              </button>
            </div>
          </div>
          <div class="field-error" id="modal-auth-err" hidden></div>
          <button type="submit" class="btn-primary" id="modal-auth-submit">${mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}</button>
        </form>
      </div>
    `;
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
    $("#close-auth").onclick = () => els.authModal.close();
    $("#tab-login").onclick = () => { mode = "login"; render(); };
    $("#tab-register").onclick = () => { mode = "register"; render(); };
    $("#modal-toggle-pw").onclick = () => {
      const inp = $("#auth-password");
      const isHidden = inp.type === "password";
      inp.type = isHidden ? "text" : "password";
      $("#modal-toggle-pw").innerHTML = `<i data-lucide="${isHidden ? "eye-off" : "eye"}" class="icon-sm"></i>`;
      renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
    };
    $("#auth-form").onsubmit = async (e) => {
      e.preventDefault();
      const btn = $("#modal-auth-submit");
      const errEl = $("#modal-auth-err");
      errEl.hidden = true;
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        const endpoint = mode === "login" ? "/api/auth/login" : "/api/auth/register";
        const payload = mode === "login"
          ? { username: $("#auth-username").value.trim(), password: $("#auth-password").value }
          : { email: $("#auth-email").value.trim(), username: $("#auth-username").value.trim(), password: $("#auth-password").value };
        const res = await api(endpoint, { method: "POST", body: JSON.stringify(payload) });
        state.user = res.user;
        renderAuthUI();
        showLanding(false);
        els.authModal.close();
        showToast(`Xin chào ${state.user.displayName}!`);
        if (!localStorage.getItem(GUIDE_KEY)) {
          openGuideModal();
          localStorage.setItem(GUIDE_KEY, "1");
        }
        if (onSuccess) onSuccess();
      } catch (err) {
        errEl.textContent = err.message;
        errEl.hidden = false;
      } finally {
        btn.disabled = false;
      }
    };
  };
  render();
  els.authModal.showModal();
}

function renderAccountPanel() {
  if (!state.user) {
    els.accountPanel.innerHTML = `
      <div class="panel-card">
        <h2>Tài khoản của bạn</h2>
        <p class="card-sub">Đăng nhập để cập nhật tình hình quán realtime, lưu đánh giá và rủ bạn bè đặt quán chung.</p>
        <div class="card-actions" style="margin-top:12px">
          <button type="button" class="btn-primary" id="acc-login">Đăng nhập</button>
          <button type="button" class="btn-secondary" id="acc-register">Đăng ký</button>
        </div>
      </div>
    `;
    $("#acc-login").onclick = () => openAuthModal("login");
    $("#acc-register").onclick = () => openAuthModal("register");
    return;
  }
  const colors = ["#059669", "#0f766e", "#1d4ed8", "#b45309", "#6d28d9", "#be123c"];
  let selectedColor = state.user.avatarColor || "#059669";
  const isEn = state.lang === "en";

  els.accountPanel.innerHTML = `
    <div class="panel-card">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <div class="user-avatar" id="profile-avatar-preview" style="width:52px;height:52px;font-size:20px;background:${selectedColor}">${state.user.displayName.slice(0, 1).toUpperCase()}</div>
        <div>
          <h2 style="margin:0">${escapeHtml(state.user.displayName)}</h2>
          <p class="card-sub">@${escapeHtml(state.user.username)}</p>
        </div>
      </div>
      <form id="profile-form" class="form-stack">
        <div class="input-field">
          <label for="profile-display">${isEn ? "Display name" : "Tên hiển thị"}</label>
          <input type="text" id="profile-display" value="${escapeHtml(state.user.displayName)}" minlength="2" maxlength="40" required />
        </div>
        <div class="input-field">
          <span>${isEn ? "Avatar color" : "Màu đại diện"}</span>
          <div class="color-swatches">
            ${colors.map((c) => `<button type="button" class="color-swatch ${c === selectedColor ? "selected" : ""}" data-color="${c}" style="background:${c}" aria-label="${c}"></button>`).join("")}
          </div>
        </div>
        <button type="submit" class="btn-primary">${isEn ? "Save profile" : "Lưu hồ sơ"}</button>
      </form>
    </div>

    <div class="panel-card">
      <h3 style="margin-bottom:4px">${isEn ? "Settings" : "Cài đặt hệ thống"}</h3>
      <div class="settings-row">
        <div>
          <strong>${isEn ? "Language" : "Ngôn ngữ"}</strong>
          <div class="card-sub">${isEn ? "Choose interface language" : "Chọn ngôn ngữ hiển thị"}</div>
        </div>
        <select id="setting-lang" style="padding:8px 12px;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--surface-2)">
          <option value="vi" ${state.lang === "vi" ? "selected" : ""}>Tiếng Việt</option>
          <option value="en" ${state.lang === "en" ? "selected" : ""}>English</option>
        </select>
      </div>
      <div class="settings-row">
        <div>
          <strong>${isEn ? "Appearance" : "Giao diện"}</strong>
          <div class="card-sub">${isEn ? "Light or Dark mode" : "Chế độ Sáng hoặc Tối"}</div>
        </div>
        <select id="setting-theme" style="padding:8px 12px;border-radius:var(--radius-sm);border:1px solid var(--border);background:var(--surface-2)">
          <option value="light" ${state.theme === "light" ? "selected" : ""}>${isEn ? "Light" : "Sáng"}</option>
          <option value="dark" ${state.theme === "dark" ? "selected" : ""}>${isEn ? "Dark" : "Tối"}</option>
        </select>
      </div>
      <div class="settings-row">
        <div>
          <strong>${isEn ? "Quick Guide" : "Hướng dẫn thao tác"}</strong>
          <div class="card-sub">${isEn ? "How to find spots & create group lunch" : "Cách tìm quán, tạo nhóm & chia sẻ link mời"}</div>
        </div>
        <button type="button" class="btn-secondary" id="acc-guide-btn">
          <i data-lucide="help-circle" class="icon-sm"></i>
          <span>${isEn ? "Open" : "Xem"}</span>
        </button>
      </div>
    </div>

    <div class="panel-card">
      <button type="button" class="btn-secondary" id="acc-logout" style="width:100%;color:var(--danger);border-color:var(--danger-soft)">
        <i data-lucide="log-out" class="icon-sm"></i>
        <span>${isEn ? "Sign out" : "Đăng xuất"}</span>
      </button>
    </div>
  `;
  renderIcons();

  els.accountPanel.querySelectorAll(".color-swatch").forEach((btn) => {
    btn.onclick = () => {
      selectedColor = btn.dataset.color;
      $("#profile-avatar-preview").style.background = selectedColor;
      els.accountPanel.querySelectorAll(".color-swatch").forEach((b) => b.classList.toggle("selected", b === btn));
    };
  });

  $("#profile-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api("/api/auth/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: $("#profile-display").value.trim(),
          avatarColor: selectedColor
        })
      });
      state.user = res.user;
      renderAuthUI();
      showToast(isEn ? "Profile updated!" : "Đã cập nhật hồ sơ!");
    } catch (err) {
      showToast(err.message);
    }
  };

  $("#setting-lang").onchange = (e) => {
    applyLanguage(e.target.value);
    renderAccountPanel();
    showToast(e.target.value === "en" ? "Language: English" : "Ngôn ngữ: Tiếng Việt");
  };

  $("#setting-theme").onchange = (e) => {
    applyTheme(e.target.value);
  };

  $("#acc-guide-btn").onclick = () => openGuideModal();

  $("#acc-logout").onclick = async () => {
    await api("/api/auth/logout", { method: "POST" });
    state.user = null;
    state.session = {};
    saveJson(SESSION_KEY, {});
    renderAuthUI();
    showLanding(true);
    showToast(isEn ? "Signed out" : "Đã đăng xuất");
  };
}

function applyTheme(theme) {
  state.theme = theme === "dark" ? "dark" : "light";
  localStorage.setItem(THEME_KEY, state.theme);
  document.documentElement.setAttribute("data-theme", state.theme);
}

function applyLanguage(lang) {
  state.lang = lang === "en" ? "en" : "vi";
  localStorage.setItem(LANG_KEY, state.lang);
  const dict = I18N[state.lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  if ($("#list-title")) $("#list-title").textContent = dict.list_title;
  if ($("#search-input")) $("#search-input").placeholder = dict.search_ph;
}

function openGuideModal() {
  const isEn = state.lang === "en";
  els.guideModal.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow"><i data-lucide="help-circle" class="icon-xs"></i> ${isEn ? "Quick Onboarding" : "Hướng dẫn nhanh"}</p>
          <h3>${isEn ? "How to use Kịp giờ" : "Thao tác sử dụng Kịp giờ"}</h3>
        </div>
        <button type="button" class="icon-btn" id="close-guide"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <div class="form-stack">
        <div class="guide-step">
          <div class="guide-num">1</div>
          <div>
            <strong>${isEn ? "Find spots by your class schedule" : "Tìm quán theo lịch học"}</strong>
            <p class="card-sub">${isEn ? "Pick your HUST building and next class time. The app filters restaurants you can reach, eat, and return in time." : "Chọn tòa nhà học (D9, C1...) và giờ vào lớp. Hệ thống tự tính thời gian đi bộ, ăn uống và gợi ý quán kịp giờ."}</p>
          </div>
        </div>
        <div class="guide-step">
          <div class="guide-num">2</div>
          <div>
            <strong>${isEn ? "Report live crowd status" : "Cập nhật tình hình quán realtime"}</strong>
            <p class="card-sub">${isEn ? "Tap 'Report status' on any restaurant card to share current crowd level and wait time with other students." : "Bấm 'Báo tình hình' trên thẻ quán để chia sẻ độ đông (Vắng/Vừa/Đông) và thời gian chờ thực tế."}</p>
          </div>
        </div>
        <div class="guide-step">
          <div class="guide-num">3</div>
          <div>
            <strong>${isEn ? "Create a Group & Share Invite Link" : "Tạo nhóm ăn & Chia sẻ lời mời"}</strong>
            <p class="card-sub">${isEn ? "Open 'Group Lunch', create a room, tap 'Copy invite link' to send to friends. Everyone votes live and the host confirms the winner!" : "Vào tab 'Nhóm ăn', tạo phòng mới rồi bấm 'Sao chép link mời' gửi cho bạn bè. Mọi người bình chọn realtime và chủ phòng chốt quán!"}</p>
          </div>
        </div>
        <button type="button" class="btn-primary btn-lg" id="guide-done-btn">${isEn ? "Got it, let's start!" : "Đã hiểu, bắt đầu ngay!"}</button>
      </div>
    </div>
  `;
  els.guideModal.showModal();
  renderIcons();
  $("#close-guide").onclick = () => els.guideModal.close();
  $("#guide-done-btn").onclick = () => els.guideModal.close();
}

async function syncGroupRoom() {
  if (!state.session.code) return;
  try {
    const fresh = await api(`/api/groups/${encodeURIComponent(state.session.code)}`);
    const prevJson = JSON.stringify(state.session.group?.tally || {});
    const nextJson = JSON.stringify(fresh.tally || {});
    const prevMembers = state.session.group?.members?.length || 0;
    const prevStatus = state.session.group?.status;
    state.session.group = fresh;
    saveJson(SESSION_KEY, state.session);
    if (prevJson !== nextJson || prevMembers !== fresh.members.length || prevStatus !== fresh.status) {
      renderGroupPanel();
    }
  } catch {
    // Ignore transient network errors; will retry on next tick or online event
  }
}

function renderGroupStepper(activeStep) {
  const isEn = state.lang === "en";
  const collapsed = state.groupGuideCollapsed;
  const steps = isEn
    ? [
        ["Create or join", "Enter a group name or paste an invite code."],
        ["Invite friends", "Tap 'Copy invite link' and send it to your friends."],
        ["Pick & Vote", "Scroll down and tap 'Vote' on the spot/dish you want."],
        ["Confirm spot", "Watch live results and tap 'Confirm' when ready."]
      ]
    : [
        ["Tạo hoặc vào phòng", "Nhập tên nhóm để tạo phòng hoặc nhập mã từ bạn bè."],
        ["Mời bạn bè", "Bấm 'Sao chép link mời' và gửi qua Zalo/Messenger."],
        ["Chọn quán & Món", "Kéo xuống danh sách quán và bấm 'Bình chọn' quán bạn thích."],
        ["Chốt địa điểm", "Xem kết quả realtime và bấm 'Chốt địa điểm' để đi ăn."]
      ];
  return `
    <div class="panel-card group-guide-card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;${collapsed ? "" : "margin-bottom:10px"}">
        <p class="eyebrow" style="margin:0"><i data-lucide="compass" class="icon-xs"></i> ${isEn ? "Step-by-step guide" : "Hướng dẫn thao tác nhóm ăn"}</p>
        <label class="guide-toggle-wrap">
          <span>${collapsed ? (isEn ? "Show guide" : "Mở rộng") : (isEn ? "Collapse" : "Thu gọn")}</span>
          <button type="button" role="switch" id="toggle-group-guide" class="toggle-switch ${collapsed ? "" : "is-on"}" aria-checked="${!collapsed}" aria-label="${isEn ? "Toggle guide" : "Bật tắt hướng dẫn"}">
            <span class="toggle-thumb"></span>
          </button>
        </label>
      </div>
      ${collapsed ? "" : `
        <div class="group-stepper">
          ${steps.map(([title, desc], i) => {
            const num = i + 1;
            const cls = num === activeStep ? "is-active" : num < activeStep ? "is-done" : "";
            return `
              <div class="stepper-item ${cls}">
                <span class="guide-num">${num < activeStep ? "✓" : num}</span>
                <div>
                  <strong style="font-size:13px;display:block">${title}</strong>
                  <span class="card-sub">${desc}</span>
                </div>
              </div>
            `;
          }).join("")}
        </div>
      `}
    </div>
  `;
}

async function renderGroupPanel() {
  if (state.session.group) {
    const g = state.session.group;
    const isHost = g.hostId === state.session.memberId;
    const inviteUrl = `${location.origin}/?join=${g.code}`;
    const shops = state.result?.restaurants || [];
    const myVote = g.votes.find((v) => v.memberId === state.session.memberId);
    const myChoiceId = myVote?.restaurantIds?.[0] || null;

    const rawTally = Array.isArray(g.tally)
      ? g.tally
      : Object.entries(g.tally || {}).map(([restaurantId, votes]) => ({ restaurantId, votes }));
    const tallyMap = Object.fromEntries(rawTally.map((r) => [r.restaurantId, Number(r.votes || 0)]));
    const tallyEntries = rawTally
      .filter((r) => Number(r.votes || 0) > 0)
      .sort((a, b) => Number(b.votes) - Number(a.votes));
    const totalVotes = tallyEntries.reduce((acc, r) => acc + Number(r.votes), 0);
    const topCount = Number(tallyEntries[0]?.votes || 0);
    const leaders = tallyEntries.filter((r) => Number(r.votes) === topCount);
    const isTie = leaders.length > 1 && topCount > 0;
    const votedMemberIds = new Set(g.votes.filter((v) => v.restaurantIds?.length).map((v) => v.memberId));
    const unvotedCount = Math.max(0, g.members.length - votedMemberIds.size);
    const activeStep = g.status === "confirmed" ? 5 : myChoiceId ? 4 : g.members.length > 1 ? 3 : 2;

    els.groupPanel.innerHTML = `
      ${renderGroupStepper(activeStep)}
      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
          <div>
            <p class="eyebrow"><i data-lucide="users" class="icon-xs"></i> Phòng nhóm · Mã ${escapeHtml(g.code)} · ${g.status === "confirmed" ? "Đã chốt" : "Đang bình chọn"}</p>
            <h2 style="margin-top:4px">${escapeHtml(g.name)}</h2>
          </div>
          <div style="display:flex;gap:8px">
            <button type="button" class="btn-primary" id="copy-invite"><i data-lucide="share-2" class="icon-sm"></i> Sao chép link mời</button>
            <button type="button" class="btn-secondary" id="leave-group">Rời phòng</button>
          </div>
        </div>

        <div class="member-chips" style="display:flex;flex-wrap:wrap;gap:6px;margin-top:12px">
          ${g.members.map((m) => {
            const hasVoted = votedMemberIds.has(m.id);
            return `<span class="stat-pill" style="${hasVoted ? "background:var(--primary-soft);color:var(--primary);border:1px solid var(--primary-border)" : ""}">
              <i data-lucide="${hasVoted ? "check" : "clock"}" class="icon-xs"></i>
              ${escapeHtml(m.name)}${m.id === g.hostId ? " (Chủ phòng)" : ""}
            </span>`;
          }).join("")}
        </div>
        <p class="card-sub" style="margin-top:8px">${g.members.length} thành viên · ${votedMemberIds.size}/${g.members.length} người đã bình chọn</p>

        ${g.winner ? `
          <div class="live-note-box" style="margin-top:12px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">
            <div><strong>Đã chốt: ${escapeHtml(g.winner.name)}</strong> (${escapeHtml(g.winner.address)})</div>
            <a class="btn-primary" href="${escapeHtml(g.winner.mapsUrl)}" target="_blank" rel="noopener" style="text-decoration:none"><i data-lucide="map-pin" class="icon-sm"></i> Chỉ đường</a>
          </div>
        ` : ""}
      </div>

      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <div>
            <p class="eyebrow"><span class="live-dot"></span> Thống kê trực tiếp</p>
            <h3 style="margin:2px 0 0">Kết quả bình chọn realtime</h3>
          </div>
          ${isHost && g.status === "open" ? `<button type="button" class="btn-primary" id="confirm-group" ${totalVotes === 0 ? "disabled" : ""}><i data-lucide="check" class="icon-sm"></i> Chốt địa điểm</button>` : ""}
        </div>

        <div class="vote-kpi-grid">
          <div class="vote-kpi">
            <span class="vote-kpi-num">${totalVotes}</span>
            <span class="vote-kpi-label">Tổng phiếu</span>
          </div>
          <div class="vote-kpi">
            <span class="vote-kpi-num">${votedMemberIds.size}/${g.members.length}</span>
            <span class="vote-kpi-label">Đã bình chọn</span>
          </div>
          <div class="vote-kpi">
            <span class="vote-kpi-num">${unvotedCount}</span>
            <span class="vote-kpi-label">Chưa chọn</span>
          </div>
        </div>

        ${isTie ? `<div class="live-note-box" style="background:var(--warn-soft);border-color:#fde68a;color:#92400e;margin-bottom:10px">Đang hòa phiếu (${topCount} phiếu). Hãy bình chọn thêm hoặc thống nhất trước khi chốt.</div>` : ""}
        ${tallyEntries.length === 0 ? `<p class="card-sub">Chưa có phiếu bình chọn nào. Hãy chọn quán bên dưới để bắt đầu!</p>` : `
          <div class="vote-list">
            ${tallyEntries.map((row, idx) => {
              const shopId = row.restaurantId;
              const count = Number(row.votes);
              const shop = shops.find((s) => s.id === shopId);
              const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
              const isLeader = idx === 0 && !isTie;
              const voters = g.votes
                .filter((v) => v.restaurantIds?.includes(shopId))
                .map((v) => g.members.find((m) => m.id === v.memberId)?.name)
                .filter(Boolean);
              return `
                <div class="vote-rank-card ${isLeader ? "is-leader" : ""}">
                  <div class="vote-rank-top">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <span class="rank-pill ${isLeader ? "rank-1" : ""}">#${idx + 1}</span>
                      ${shop?.image ? `<img src="${escapeHtml(shop.image)}" alt="" style="width:40px;height:40px;border-radius:8px;object-fit:cover;flex-shrink:0" />` : ""}
                      <div style="min-width:0">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <strong style="font-size:14px">${escapeHtml(shop?.name || row.name || shopId)}</strong>
                          ${isLeader ? `<span class="badge safe">Dẫn đầu</span>` : ""}
                        </div>
                        <div class="card-sub">${voters.length ? `Đã chọn: ${voters.map(escapeHtml).join(", ")}` : ""}</div>
                      </div>
                    </div>
                    <div style="text-align:right;flex-shrink:0">
                      <strong style="font-size:15px;color:var(--primary)">${pct}%</strong>
                      <div class="card-sub">${count} phiếu</div>
                    </div>
                  </div>
                  <div class="vote-bar-track">
                    <div class="vote-bar-fill" style="width:${pct}%"></div>
                  </div>
                </div>
              `;
            }).join("")}
          </div>
        `}
      </div>

      <div class="panel-card">
        <h3>Chọn quán ăn (${shops.length} quán)</h3>
        <div class="vote-list">
          ${shops.slice(0, 15).map((s) => {
            const count = tallyMap[s.id] || 0;
            const isMine = myChoiceId === s.id;
            return `
              <div class="vote-item" style="${isMine ? "border-color:var(--primary);background:var(--primary-soft)" : ""}">
                <div style="display:flex;align-items:center;gap:10px">
                  <img src="${escapeHtml(s.image)}" alt="${escapeHtml(s.name)}" style="width:48px;height:48px;border-radius:8px;object-fit:cover" />
                  <div>
                    <strong>${escapeHtml(s.name)}</strong>
                    <div class="card-sub">${s.distanceMeters}m · ~${formatPrice(s.avgPrice)} · ★ ${s.rating} · <strong>${count} phiếu</strong></div>
                  </div>
                </div>
                ${g.status === "open" ? `
                  <button type="button" class="${isMine ? "btn-secondary" : "btn-primary"}" data-vote="${s.id}" ${isMine ? 'data-unvote="1"' : ""}>
                    <i data-lucide="${isMine ? "check" : "vote"}" class="icon-sm"></i>
                    <span>${isMine ? "Đã chọn (Bỏ)" : "Bình chọn"}</span>
                  </button>
                ` : ""}
              </div>
            `;
          }).join("")}
        </div>
      </div>
    `;

    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }

    $("#copy-invite").onclick = async () => {
      await navigator.clipboard.writeText(inviteUrl);
      showToast("Đã sao chép link mời bạn bè!");
    };
    $("#leave-group").onclick = () => {
      state.session = {};
      saveJson(SESSION_KEY, state.session);
      renderGroupPanel();
    };
    if ($("#confirm-group")) {
      $("#confirm-group").onclick = async () => {
        try {
          const updated = await api(`/api/groups/${g.code}/confirm`, {
            method: "POST",
            body: JSON.stringify({ memberId: state.session.memberId })
          });
          state.session.group = updated;
          saveJson(SESSION_KEY, state.session);
          renderGroupPanel();
          showToast("Đã chốt quán cho nhóm!");
        } catch (err) {
          showToast(err.message);
        }
      };
    }
    els.groupPanel.querySelectorAll("[data-vote]").forEach((btn) => {
      btn.onclick = async () => {
        if (btn.disabled) return;
        btn.disabled = true;
        const isUnvote = btn.dataset.unvote === "1";
        const prevGroup = structuredClone(state.session.group);
        try {
          const updated = await api(`/api/groups/${g.code}/votes`, {
            method: "POST",
            body: JSON.stringify({
              memberId: state.session.memberId,
              restaurantIds: isUnvote ? [] : [btn.dataset.vote]
            })
          });
          state.session.group = updated;
          saveJson(SESSION_KEY, state.session);
          renderGroupPanel();
          showToast(isUnvote ? "Đã rút phiếu bình chọn" : "Đã ghi nhận phiếu bầu!");
        } catch (err) {
          state.session.group = prevGroup;
          showToast(err.message);
          renderGroupPanel();
        }
      };
    });
    return;
  }

  els.groupPanel.innerHTML = `
    ${renderGroupStepper(1)}
    <div class="panel-card">
      <h2>Rủ bạn bè đặt quán chung</h2>
      <p class="card-sub">Tạo phòng bình chọn hoặc nhập mã phòng để cùng bạn bè chốt quán ăn trưa nhanh chóng.</p>
      <form id="create-group-form" class="form-stack" style="margin-top:12px">
        <label class="input-field">
          Tên nhóm
          <input type="text" id="group-name" placeholder="VD: Team B ăn trưa thứ 4" required />
        </label>
        <label class="input-field">
          Tên của bạn
          <input type="text" id="host-name" value="${escapeHtml(state.user?.displayName || "")}" placeholder="VD: Minh K67" required />
        </label>
        <button type="submit" class="btn-primary">Tạo phòng mới</button>
      </form>
    </div>
    <div class="panel-card">
      <h3>Tham gia bằng mã phòng</h3>
      <form id="join-code-form" class="search-bar-row" style="margin-top:8px">
        <input type="text" id="join-code-input" placeholder="Nhập mã phòng..." style="flex:1;padding:10px;border-radius:10px;border:1px solid var(--border)" required />
        <button type="submit" class="btn-secondary">Vào phòng</button>
      </form>
    </div>
  `;

  renderIcons();
  if ($("#toggle-group-guide")) {
    $("#toggle-group-guide").onclick = () => {
      state.groupGuideCollapsed = !state.groupGuideCollapsed;
      renderGroupPanel();
    };
  }
  $("#create-group-form").onsubmit = async (e) => {
    e.preventDefault();
    try {
      const res = await api("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name: $("#group-name").value,
          hostName: $("#host-name").value,
          buildingId: els.building.value || "D9"
        })
      });
      state.session = { code: res.code, memberId: res.member.id, group: res };
      saveJson(SESSION_KEY, state.session);
      renderGroupPanel();
      showToast("Đã tạo phòng nhóm!");
    } catch (err) {
      showToast(err.message);
    }
  };

  $("#join-code-form").onsubmit = async (e) => {
    e.preventDefault();
    await openJoin($("#join-code-input").value.trim());
  };
}

async function openJoin(code) {
  try {
    const group = await api(`/api/groups/${encodeURIComponent(code)}`);
    const displayName = state.user?.displayName || prompt(`Nhập tên của bạn để vào nhóm "${group.name}":`);
    if (!displayName) return;
    const res = await api(`/api/groups/${encodeURIComponent(code)}/join`, {
      method: "POST",
      body: JSON.stringify({ displayName })
    });
    state.session = { code: res.code, memberId: res.member.id, group: res };
    saveJson(SESSION_KEY, state.session);
    switchTab("group");
  } catch (err) {
    showToast(err.message);
  }
}

async function loadGroup(code) {
  try {
    const group = await api(`/api/groups/${encodeURIComponent(code)}`);
    state.session.group = group;
  } catch {
    state.session = {};
    saveJson(SESSION_KEY, state.session);
  }
}

function paintFilterLabels() {
  els.distanceLabel.textContent = `${els.distance.value}m`;
  els.priceLabel.textContent = formatPrice(Number(els.price.value));
  els.minutesLabel.textContent = `${els.minutes.value} phút`;
}

function savePreferences() {
  saveJson(FILTER_KEY, {
    maxDistanceM: Number(els.distance.value),
    maxPrice: Number(els.price.value),
    minRating: Number(els.rating.value),
    maxTotalMinutes: Number(els.minutes.value),
    sort: els.sort.value
  });
  saveJson(CLASS_KEY, { building: els.building.value, nextClassAt: els.nextClass.value });
}

function suggestClass(now, offset) {
  const today = new Date(now);
  for (const p of PERIODS) {
    const [h, m] = p.split(":").map(Number);
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate(), h, m);
    if (d.getTime() - now.getTime() > 35 * 60000) return d;
  }
  return new Date(now.getTime() + 90 * 60000);
}

function toLocalInput(d) {
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatPrice(v) {
  return `${Math.round(v / 1000)}k`;
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.hidden = false;
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => (els.toast.hidden = true), 3000);
}

async function api(url, options = {}) {
  const res = await fetch(url, {
    ...options,
    credentials: "same-origin",
    headers: { "Content-Type": "application/json", ...(options.headers || {}) }
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Lỗi ${res.status}`);
    if (data.field) err.field = data.field;
    throw err;
  }
  return data;
}

function loadJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}

function saveJson(key, val) {
  localStorage.setItem(key, JSON.stringify(val));
}

function escapeHtml(str) {
  return String(str ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}
