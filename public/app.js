// Giờ bắt đầu tiết 1 đến tiết 12 theo khung giờ chuẩn của trường.
const PERIODS = ["06:45", "07:30", "08:25", "09:20", "10:15", "11:00", "12:30", "13:15", "14:10", "15:05", "16:00", "16:45"];
const FILTER_KEY = "team-b-filters-v2";
const CLASS_KEY = "team-b-class";
const SESSION_KEY = "team-b-session";
const MY_GROUPS_KEY = "team-b-my-groups";

function loadMyGroups() {
  const list = loadJson(MY_GROUPS_KEY, []);
  return Array.isArray(list) ? list.filter(item => item.status !== "closed") : [];
}

function rememberMyGroup(group, member) {
  if (!group?.code) return;
  if (group.status === "closed") { forgetMyGroup(group.code); return; }
  const current = loadMyGroups().filter((item) => item.code !== group.code);
  current.unshift({
    code: group.code,
    name: group.name,
    status: group.status,
    lunchStart: group.lunchStart || null,
    lunchEnd: group.lunchEnd || null,
    memberCount: group.members?.length || 1,
    memberId: member?.id || null,
    guestToken: member?.guestToken || null
  });
  saveJson(MY_GROUPS_KEY, current.slice(0, 20));
}

function forgetMyGroup(code) {
  if (!code) return;
  saveJson(MY_GROUPS_KEY, loadMyGroups().filter((item) => item.code !== code));
}

function isUnavailableRoom(error) {
  return error?.status === 404 || error?.status === 410;
}

function clearRoomSession(code, message) {
  forgetMyGroup(code);
  if (state.session.code !== code) return;
  state.session = {};
  saveJson(SESSION_KEY, state.session);
  state.roomSearch = "";
  state.roomSettingsOpen = false;
  state.confirmAsk = null;
  state.groupSubTab = "mine";
  if (state.tab === "group" && !state.tour) renderGroupPanel();
  if (message) showToast(message);
}
const THEME_KEY = "team-b-theme";
const CHRISTMAS_KEY = "team-b-christmas";
const LANG_KEY = "team-b-lang";
const GUIDE_KEYS = {
  explore: "team-b-tour-explore-seen",
  group: "team-b-tour-group-seen"
};
const PRESENT_KEY = "team-b-present";

// Chế độ trình chiếu: bật bằng link ?present=1, mở lại link thường là tắt.
(() => {
  const q = new URLSearchParams(location.search).get("present");
  // Không nhớ giữa các lần mở: nút tắt đang ẩn nên ai lỡ bật sẽ bị kẹt ở chế độ chữ to.
  localStorage.removeItem(PRESENT_KEY);
  document.documentElement.classList.toggle("present-mode", q === "1");
})();

function isPresentMode() {
  return document.documentElement.classList.contains("present-mode");
}

function togglePresentMode() {
  const on = !isPresentMode();
  document.documentElement.classList.toggle("present-mode", on);
  syncPresentButton();
  if (state.tab === "group") {
    state.groupGuideCollapsed = on;
    renderGroupPanel();
  }
  showToast(on ? "Đã bật chế độ trình chiếu" : "Đã tắt chế độ trình chiếu");
}

function syncPresentButton() {
  const btn = document.getElementById("present-btn");
  if (!btn) return;
  btn.classList.toggle("is-on", isPresentMode());
  btn.setAttribute("aria-pressed", String(isPresentMode()));
}

const I18N = {
  vi: {
    nav_explore: "Tìm quán",
    nav_group: "Nhóm ăn",
    nav_account: "Cá nhân",
    search_ph: "Tìm quán, món ăn…",
    btn_filters: "Bộ lọc"
  },
  en: {
    nav_explore: "Explore",
    nav_group: "Group Lunch",
    nav_account: "Profile",
    search_ph: "Search places, dishes…",
    btn_filters: "Filters"
  }
};

const $ = (sel) => document.querySelector(sel);

const els = {
  building: $("#building"),
  nextClass: $("#next-class"),
  classSlot: $("#class-slot"),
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
  reviewModal: $("#review-modal"),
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
  christmas: localStorage.getItem(CHRISTMAS_KEY) !== "off",
  lang: localStorage.getItem(LANG_KEY) || "vi",
  groupGuideCollapsed: false,
  stream: null,
  tour: null,
  tourReady: false
};

init();

async function init() {
  applyTheme(state.theme);
  applyChristmasTheme(state.christmas);
  applyLanguage(state.lang);
  const startupInvite = new URLSearchParams(location.search).get("join");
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
    const buildingOptions = state.buildings.map((b) => `<option value="${b.id}">${escapeHtml(b.name)}</option>`).join("");
    els.building.innerHTML = `<option value="__gps__">📍 Định vị hiện tại (GPS)</option>${buildingOptions}`;
    if (savedClass?.building && state.buildings.some((b) => b.id === savedClass.building)) {
      els.building.value = savedClass.building;
    } else if (state.buildings[0]) {
      els.building.value = state.buildings[0].id;
    }
    const savedTime = savedClass?.nextClassAt ? Date.parse(savedClass.nextClassAt) : NaN;
    els.nextClass.value = Number.isFinite(savedTime) && savedTime > Date.now() + 35 * 60000
      ? savedClass.nextClassAt
      : toLocalInput(suggestClass(new Date()));
    renderClassSlots();

    paintFilterLabels();
    bind();

    const joinCode = startupInvite;
    if (state.user) {
      showLanding(false);
      if (joinCode) {
        await refresh().catch(() => {});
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
    } else if (joinCode) {
      // Khách mở link mời: vào thẳng phòng bằng tên hiển thị, không cần đăng nhập.
      showLanding(false);
      await refresh().catch(() => {});
      revealApp();
      await openJoin(joinCode);
    } else if (state.session.code && state.session.guestToken) {
      showLanding(false);
      await refresh().catch(() => {});
      await loadGroup(state.session.code);
      switchTab(state.session.code ? "group" : "explore");
    } else {
      showLanding(true);
      await refresh().catch(() => {});
      if (meData.expired) {
        showToast("Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.");
      }
    }
  } finally {
    revealApp();
    renderIcons();
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
  }
  state.tourReady = true;
  const resetToken = new URLSearchParams(location.search).get("reset");
  if (resetToken) {
    history.replaceState(null, "", location.pathname);
    openResetPasswordModal(resetToken);
  } else if (!startupInvite || state.session.code === startupInvite) {
    maybeOpenTabGuide(state.tab);
  }

  setInterval(() => {
    try { updateCountdown(); } catch {}
    tickVoteDeadline();
  }, 1000);
  setInterval(() => {
    if (state.tour) return;
    if (state.tab === "explore" && !document.hidden) refresh();
    if (state.session.code && !document.hidden) syncGroupRoom();
  }, 2500);
  window.addEventListener("online", () => {
    if (!state.tour && state.session.code) syncGroupRoom();
  });
}

function revealApp() {
  els.splash.hidden = true;
  els.topbar.hidden = false;
  els.appMain.hidden = false;
  els.bottomNav.hidden = false;
}

function bind() {
  $("#nav-explore-desktop").onclick = () => switchTab("explore");
  $("#nav-group-desktop").onclick = () => switchTab("group");
  $("#nav-account-desktop").onclick = () => switchTab("account");
  $("#nav-explore-mobile").onclick = () => switchTab("explore");
  $("#nav-group-mobile").onclick = () => switchTab("group");
  $("#nav-account-mobile").onclick = () => switchTab("account");
  $("#help-explore-btn").onclick = () => openGuideModal("explore");
  $("#help-group-btn").onclick = () => openGuideModal("group");
  $("#present-btn").onclick = () => togglePresentMode();
  syncPresentButton();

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
        switchTab("group", false, true);
        await openJoin(joinCode);
      } else {
        switchTab("explore");
      }
      showToast(`Xin chào ${state.user.displayName}!`);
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
    if (!state.user && !state.session.guestToken) {
      showToast("Vui lòng đăng nhập để tạo nhóm hoặc mở liên kết mời.");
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

  [els.nextClass, els.distance, els.price, els.rating, els.minutes, els.sort].forEach((el) => {
    el.onchange = () => {
      paintFilterLabels();
      savePreferences();
      refresh();
      if (el === els.nextClass) shareSchedule();
    };
  });

  els.building.onchange = () => {
    if (els.building.value === "__gps__") {
      requestCurrentGps();
      return;
    }
    state.gps = null;
    savePreferences();
    refresh();
    shareSchedule();
  };

  els.classSlot.onchange = () => {
    els.nextClass.value = els.classSlot.value;
    savePreferences();
    refresh();
    shareSchedule();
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

function switchTab(tab, tourPreview = false, skipTour = false) {
  if (!tourPreview && tab === "group" && !state.session.guestToken && !state.user) {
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
  els.authBtn.classList.toggle("active", tab === "account");
  els.contextCard.hidden = tab === "account";
  syncScheduleCard();
  $("#nav-explore-mobile").classList.toggle("active", tab === "explore");
  $("#nav-group-mobile").classList.toggle("active", tab === "group");
  $("#nav-account-mobile").classList.toggle("active", tab === "account");

  let contentReady;
  if (tab === "explore" && !state.result) contentReady = refresh().catch(() => {});
  if (tab === "group" && !tourPreview) {
    if (state.session.code) syncGroupRoom();
    state.groupGuideCollapsed = isPresentMode() || Boolean(state.session.group);
    contentReady = renderGroupPanel();
  }
  if (tab === "account") renderAccountPanel();
  if (!tourPreview && !skipTour && state.tourReady) {
    Promise.resolve(contentReady).then(() => maybeOpenTabGuide(tab)).catch(() => {});
  }
}

function renderIcons() {
  if (window.lucide) window.lucide.createIcons();
}

function renderAuthUI() {
  // Đã đăng nhập thì bấm vào tên mình để mở trang cá nhân, không cần thêm một nút trùng.
  $("#nav-account-desktop").hidden = Boolean(state.user);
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

function effectiveBuildingId() {
  if (els.building.value === "__gps__") {
    return state.gps?.nearestId || state.buildings[0]?.id || "D9";
  }
  return els.building.value || "D9";
}

function findNearestBuilding(lat, lng) {
  let best = state.buildings[0] || { id: "D9", name: "Nhà D9" };
  let minD = Infinity;
  for (const b of state.buildings) {
    if (typeof b.lat !== "number" || typeof b.lng !== "number") continue;
    const d = (b.lat - lat) ** 2 + (b.lng - lng) ** 2;
    if (d < minD) { minD = d; best = b; }
  }
  return best;
}

function requestCurrentGps() {
  const fallbackId = state.gps?.nearestId || state.buildings[0]?.id || "D9";
  if (!navigator.geolocation) {
    showToast("Trình duyệt không hỗ trợ định vị GPS.");
    els.building.value = fallbackId;
    return;
  }
  showToast("Đang lấy vị trí hiện tại...");
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const nearest = findNearestBuilding(lat, lng);
      state.gps = { lat, lng, nearestId: nearest.id };
      const gpsOpt = els.building.querySelector('option[value="__gps__"]');
      if (gpsOpt) gpsOpt.textContent = `📍 Vị trí hiện tại (gần ${nearest.name})`;
      savePreferences();
      refresh();
      shareSchedule();
    },
    () => {
      showToast("Không lấy được GPS. Hãy kiểm tra quyền vị trí trên trình duyệt.");
      els.building.value = fallbackId;
    },
    { enableHighAccuracy: true, timeout: 8000 }
  );
}

async function refresh() {
  const buildingId = effectiveBuildingId();
  const params = new URLSearchParams({
    building: buildingId,
    returnBuilding: buildingId,
    nextClassAt: new Date(els.nextClass.value).toISOString(),
    maxDistanceM: els.distance.value,
    maxPrice: els.price.value,
    minRating: els.rating.value,
    maxTotalMinutes: els.minutes.value,
    sort: els.sort.value
  });
  if (els.building.value === "__gps__" && state.gps) {
    params.set("lat", String(state.gps.lat));
    params.set("lng", String(state.gps.lng));
  }
  const result = await api(`/api/restaurants?${params}`);
  if (state.tour) return;
  state.result = result;
  updateCountdown();
  renderList();
}

function updateCountdown() {
  // Đã bỏ banner đếm ngược theo yêu cầu giao diện gọn nhẹ.
}

function openLightbox(src, alt = "") {
  els.lightboxImg.src = src;
  els.lightboxImg.alt = alt;
  els.lightbox.showModal();
}

// Chỉ hiện nhãn độ đông khi có báo cáo trực tiếp hoặc dữ liệu có nguồn; số ước tính chung không giúp chọn quán.
function crowdInfo(crowd) {
  if (!crowd?.reliable) return null;
  if (crowd.isLive) {
    return {
      cls: crowdBadgeClass(crowd.level),
      text: `Live · ${crowd.level} (~${crowd.waitMinutes}p)${crowd.updatedAt ? ` · ${timeAgo(crowd.updatedAt)}` : ""}`,
      hint: `Chủ quán cập nhật ${timeAgo(crowd.updatedAt).toLowerCase()}`
    };
  }
  return {
    cls: crowdBadgeClass(crowd.level),
    text: `Theo khung giờ · ${crowd.level} (~${crowd.waitMinutes}p)`,
    hint: `Nguồn: ${crowd.source} · cập nhật ${formatDate(crowd.updatedAt)}`
  };
}

function timeBreakdown(shop) {
  return `Đi ${shop.walkMinutes}p · Chờ ~${shop.waitEstimateMinutes}p${shop.prepMinutes ? ` · Lên món ~${shop.prepMinutes}p` : ""} · Ăn ${shop.eatMinutes}p · Về ${shop.returnWalkMinutes}p`;
}

function safetyText(shop) {
  if (!shop.fits) return `Có thể trễ (${shop.totalMinutes}p)`;
  return shop.safety === "safe"
    ? `An toàn · dư ${shop.spareMinutes}p`
    : `Sát giờ · dư ${shop.spareMinutes}p`;
}

/** Bỏ dấu tiếng Việt để tìm "bun oc" vẫn ra "Bún ốc". */
function plainText(value) {
  return String(value).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
}

/** Thanh thời gian: mỗi đoạn dài theo số phút, đoạn cuối là thời gian còn dư (giới hạn để các đoạn khác vẫn đọc được). */
function timeBar(shop) {
  const parts = [
    ["walk", "Đi", shop.walkMinutes],
    ["wait", "Chờ", shop.waitEstimateMinutes + (shop.prepMinutes || 0)],
    ["eat", "Ăn", shop.eatMinutes],
    ["walk", "Về", shop.returnWalkMinutes]
  ];
  const spare = Math.min(Math.max(0, shop.spareMinutes), Math.round(shop.totalMinutes * 0.6));
  return `
    <div class="timebar" title="${escapeHtml(timeBreakdown(shop))}">
      <div class="timebar-track" aria-hidden="true">
        ${parts.map(([cls, , m]) => `<span class="seg ${cls}" style="flex-grow:${m}"></span>`).join("")}
        ${spare ? `<span class="seg spare" style="flex-grow:${spare}"></span>` : ""}
      </div>
      <p class="timebar-legend">${parts.map(([cls, label, m]) => `<span><i class="dot ${cls}"></i>${label} ${m}p</span>`).join("")}<strong>Tổng ${shop.totalMinutes}p</strong></p>
    </div>`;
}

function formatDistance(meters) {
  const m = Number(meters || 0);
  return m >= 1000 ? `${(m / 1000).toFixed(1).replace(/\.0$/, "")}km` : `${Math.round(m)}m`;
}

function shopFacts(shop) {
  return `<p class="shop-facts">
    <span><i data-lucide="footprints" class="icon-xs"></i> ${formatDistance(shop.distanceMeters)} · ${shop.walkMinutes}p đi bộ</span>
    <span><i data-lucide="wallet" class="icon-xs"></i> ~${formatPrice(shop.avgPrice)}</span>
    <span><i data-lucide="star" class="icon-xs"></i> ${shop.rating || "–"} (${shop.reviewCount || 0} đánh giá)</span>
  </p>`;
}

function crowdLevelLabel(level) {
  if (level === "Vắng" || level === "Ít") return "Vắng";
  if (level === "Vừa" || level === "Trung bình") return "Khá đông";
  if (level === "Hết bàn") return "Hết bàn";
  return "Đông";
}

function crowdSeatsLabel(crowd) {
  if (crowd?.level === "Hết bàn") return "0 chỗ";
  const match = String(crowd?.note || "").match(/(\d+)\s*(chỗ|bàn)/i);
  if (match) return `${match[1]} ${match[2].toLowerCase()}`;
  return "chưa rõ chỗ";
}

function crowdBadge(shop) {
  const crowd = shop.crowd;
  if (!crowd?.reliable) {
    return `<span class="badge neutral">Chưa cập nhật</span>`;
  }
  const ci = crowdInfo(crowd);
  const text = `${crowdLevelLabel(crowd.level)} - ${crowdSeatsLabel(crowd)}`;
  return `<span class="badge ${crowdBadgeClass(crowd.level)}" title="${escapeHtml(ci?.hint || "")}">${escapeHtml(text)}</span>`;
}

function liveNote(shop) {
  const crowd = shop.crowd;
  return crowd?.isLive && crowd.note ? `<div class="live-note-box"><strong>${escapeHtml(crowd.updatedBy)}:</strong> "${escapeHtml(crowd.note)}"</div>` : "";
}

function renderBestCard(shop) {
  return `
    <article class="card best-card card-clickable" data-detail="${shop.id}" role="button" tabindex="0" aria-label="Xem chi tiết ${escapeHtml(shop.name)}">
      <div class="card-media">
        <img src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" loading="lazy" />
        <div class="card-badges">${crowdBadge(shop)}</div>
      </div>
      <div class="card-body">
        <h4 class="card-title">${escapeHtml(shop.name)}</h4>
        ${shopFacts(shop)}
        <p class="card-sub card-address">${escapeHtml(shop.address)}</p>
      </div>
    </article>`;
}

function renderShopRow(shop) {
  return `
    <article class="card shop-row card-clickable" data-detail="${shop.id}" role="button" tabindex="0" aria-label="Xem chi tiết ${escapeHtml(shop.name)}">
      <img class="shop-row-img" src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" loading="lazy" />
      <div class="shop-row-body">
        <h4 class="card-title">${escapeHtml(shop.name)}</h4>
        <p class="shop-row-badges">
          ${crowdBadge(shop)}
        </p>
        ${shopFacts(shop)}
      </div>
    </article>`;
}

function renderList() {
  if (!state.result) return;
  let shops = [...state.result.restaurants];

  if (state.search) {
    const query = plainText(state.search);
    shops = shops.filter((s) => plainText([s.name, s.category, s.address, ...(s.dishes || [])].join(" ")).includes(query));
  }
  if (state.chip === "quiet") shops = shops.filter((s) => s.crowd?.reliable && (s.crowd.level === "Vắng" || s.crowd.level === "Ít"));
  if (state.chip === "near") shops.sort((a, b) => a.distanceMeters - b.distanceMeters);

  els.listMeta.innerHTML = `<strong>${shops.length} quán phù hợp</strong>`;
  if (!shops.length) {
    state.listHtml = null;
    els.list.innerHTML = `
      <div class="panel-card">
        <p style="margin:0 0 10px">Không tìm thấy quán phù hợp với khung giờ hoặc bộ lọc hiện tại.</p>
        <p class="card-sub">Có thể nới khoảng cách, mức giá hoặc số sao trong khi vẫn giữ giờ vào lớp.</p>
        <button type="button" class="btn-primary" id="empty-reset-btn">Nới bộ lọc</button>
      </div>
    `;
    $("#empty-reset-btn").onclick = () => {
      state.chip = "all";
      state.search = "";
      els.searchInput.value = "";
      document.querySelectorAll(".chip").forEach((b) => b.classList.toggle("active", b.dataset.chip === "all"));
      if (Number(els.distance.value) < Number(els.distance.max)) els.distance.value = Math.min(Number(els.distance.max), Number(els.distance.value) + 300);
      else if (Number(els.price.value) < Number(els.price.max)) els.price.value = Math.min(Number(els.price.max), Number(els.price.value) + 15000);
      else if (Number(els.rating.value) > 0) els.rating.value = "0";
      else els.minutes.value = els.minutes.max;
      paintFilterLabels();
      savePreferences();
      refresh();
    };
    return;
  }

  // Chỉ tách nhóm "gợi ý tốt nhất" khi đang xem danh sách mặc định; khi tìm, lọc hoặc sắp xếp thì giữ đúng thứ tự người dùng chọn.
  const split = els.sort.value === "score" && !state.search && state.chip === "all";
  const best = split ? shops.filter((s) => s.best) : [];
  const others = split ? shops.filter((s) => !s.best) : shops;
  const html = `
    ${best.length ? `
      <section>
        <div class="list-section-head"><h3><i data-lucide="sparkles" class="icon-sm"></i> Gợi ý tốt nhất cho bạn</h3><p class="card-sub">Ưu tiên quán vắng khách và gần bạn nhất</p></div>
        <div class="best-grid">${best.map(renderBestCard).join("")}</div>
      </section>` : ""}
    ${others.length ? `
      <section>
        ${best.length ? `<div class="list-section-head"><h3>Các quán khác</h3><p class="card-sub">${others.length} quán</p></div>` : ""}
        <div class="shop-rows">${others.map(renderShopRow).join("")}</div>
      </section>` : ""}
  `;
  // Danh sách tự làm mới vài giây một lần; không vẽ lại khi không có gì đổi để tránh nháy ảnh.
  if (state.listHtml === html) return;
  state.listHtml = html;
  els.list.innerHTML = html;

  renderIcons();

  els.list.querySelectorAll("[data-detail]").forEach((card) => {
    card.onclick = () => openDetail(card.dataset.detail);
    card.onkeydown = (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openDetail(card.dataset.detail);
      }
    };
  });
  els.list.querySelectorAll("[data-speed-reviews]").forEach((btn) => {
    btn.onclick = () => openDetail(btn.dataset.speedReviews, true);
  });
}

function renderMenuPhotos(photos) {
  if (!photos?.length) return "";
  return `
    <div class="menu-photos-grid">
      ${photos.map((p) => `
        <button type="button" class="menu-photo-card" data-zoom="${escapeHtml(p.photo)}" data-alt="Ảnh thực đơn" aria-label="Phóng to ảnh thực đơn">
          <img src="${escapeHtml(p.photo)}" alt="Ảnh thực đơn" loading="lazy" />
        </button>
      `).join("")}
    </div>
  `;
}

/**
 * Thực đơn: chỉ hiển thị thông tin món ăn (ảnh, tên, giá, mô tả).
 */
function renderMenu(shop) {
  const list = Array.isArray(shop.menu) ? shop.menu : [];
  if (!list.length) return `<p class="card-sub">Chưa có danh sách món ăn.</p>`;
  return `
    <div class="menu-list">
      ${list.map((m) => `
        <div class="menu-item">
          <div class="menu-item-main">
            <button type="button" class="menu-thumb" data-zoom="${escapeHtml(m.image)}" data-alt="${escapeHtml(m.name)}" aria-label="Phóng to ảnh ${escapeHtml(m.name)}">
              <img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.name)}" />
            </button>
            <div style="min-width:0">
              <span class="menu-name">${escapeHtml(m.name)}</span>
              ${m.description ? `<span class="card-sub menu-desc">${escapeHtml(m.description)}</span>` : ""}
            </div>
          </div>
          <strong class="menu-price">${formatPrice(m.price)}</strong>
        </div>
      `).join("")}
    </div>
  `;
}

const INITIAL_VISIBLE_REVIEWS = 3;
const REVIEWS_PAGE_SIZE = 5;

function renderReviews(reviews, visibleCount = INITIAL_VISIBLE_REVIEWS) {
  const list = visibleCount === Infinity ? reviews : reviews.slice(0, visibleCount);
  if (!list.length) return `<p class="card-sub">Chưa có đánh giá nào. Hãy là người đầu tiên!</p>`;
  return list.map(renderReview).join("");
}

function timeAgo(iso) {
  if (!iso) return "";
  const mins = Math.max(0, Math.floor((Date.now() - Date.parse(iso)) / 60000));
  if (mins < 1) return "Vừa xong";
  if (mins < 60) return `${mins} phút trước`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} giờ trước`;
  return `${Math.floor(hrs / 24)} ngày trước`;
}

function crowdBadgeClass(level) {
  if (level === "Vắng" || level === "Ít") return "live-quiet";
  if (level === "Vừa" || level === "Trung bình") return "live-medium";
  if (level === "Hết bàn") return "live-full";
  return "live-busy";
}

/** Chỉ chủ quán mới cập nhật được tình hình quán; server cũng kiểm tra lại quyền này. */
function ownedShop(restaurantId) {
  return state.user?.ownedRestaurants?.find((shop) => shop.id === restaurantId) || null;
}

function openStatusModal(restaurantId) {
  const shop = ownedShop(restaurantId);
  if (!shop) return;

  const presets = { "Vắng": 2, "Vừa": 6, "Đông": 12, "Hết bàn": 25 };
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
          <label for="status-seats">Số lượng chỗ trống</label>
          <input type="number" id="status-seats" min="0" max="200" placeholder="VD: 5" />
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
      if (selectedLevel === "Hết bàn") {
        $("#status-seats").value = "0";
      }
    };
  });
  $("#status-form").onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = $("#status-submit-btn");
    if (submitBtn.disabled) return;
    submitBtn.disabled = true;
    const prevText = submitBtn.textContent;
    submitBtn.textContent = "Đang gửi...";
    try {
      const seatsRaw = $("#status-seats")?.value.trim() || "";
      const note = seatsRaw !== "" ? `${seatsRaw} chỗ` : (selectedLevel === "Hết bàn" ? "0 chỗ" : "");
      await api(`/api/restaurants/${restaurantId}/status`, {
        method: "POST",
        body: JSON.stringify({
          crowdLevel: selectedLevel,
          waitMinutes: presets[selectedLevel] ?? 6,
          note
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

function formatDate(value) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

const AVATAR_PALETTES = [
  ["#ecfdf5", "#047857"],
  ["#eff6ff", "#1d4ed8"],
  ["#fef3c7", "#b45309"],
  ["#f3e8ff", "#7e22ce"],
  ["#fce7f3", "#be185d"],
  ["#e0f2fe", "#0369a1"]
];

const SAMPLE_AUTHOR_NAMES = [
  "Minh Anh",
  "Đức Huy",
  "Khánh Linh",
  "Hoàng Nam",
  "Thu Trang",
  "Tuấn Kiệt",
  "Bảo Ngọc",
  "Quốc Anh",
  "Gia Hân",
  "Thành Đạt",
  "Phương Thảo",
  "Văn Hùng"
];

function formatReviewAuthor(rawAuthor, seedKey = "") {
  const cleaned = String(rawAuthor || "").replace(/\s*\(đánh giá mẫu\)\s*/gi, "").trim();
  if (cleaned && !/^sinh viên\b/i.test(cleaned)) return cleaned;
  const seed = `${rawAuthor || ""}:${seedKey || ""}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return SAMPLE_AUTHOR_NAMES[hash % SAMPLE_AUTHOR_NAMES.length];
}

function reviewAvatar(name) {
  const words = String(name || "SV").trim().split(/\s+/).filter(Boolean);
  const initials = words.length >= 2
    ? `${words[words.length - 2][0]}${words[words.length - 1][0]}`.toUpperCase()
    : (words[0] || "SV").slice(0, 2).toUpperCase();
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) >>> 0;
  const [bg, fg] = AVATAR_PALETTES[hash % AVATAR_PALETTES.length];
  return `<span class="review-avatar" style="background:${bg};color:${fg}" aria-hidden="true">${escapeHtml(initials)}</span>`;
}

function renderReviewSummary(reviews) {
  const total = reviews.length;
  if (!total) {
    return `
      <div class="review-summary-card">
        <div class="review-summary-overall">
          <div class="review-summary-score">
            <i data-lucide="star" class="icon-md review-star-icon"></i>
            <strong>--</strong>
          </div>
          <span class="review-summary-count">Chưa có đánh giá</span>
        </div>
        <div class="review-summary-bars">
          <div class="review-bar-row">
            <span class="review-bar-label">Tốc độ</span>
            <div class="review-bar-track"><span class="review-bar-fill" style="width:0%"></span></div>
            <span class="review-bar-val">--/5</span>
          </div>
          <div class="review-bar-row">
            <span class="review-bar-label">Vệ sinh</span>
            <div class="review-bar-track"><span class="review-bar-fill" style="width:0%"></span></div>
            <span class="review-bar-val">--/5</span>
          </div>
        </div>
      </div>`;
  }
  const avgStars = (reviews.reduce((sum, r) => sum + Number(r.stars || 0), 0) / total).toFixed(1);
  const avgSpeed = reviews.reduce((sum, r) => sum + Number(r.speed || 0), 0) / total;
  const avgHygiene = reviews.reduce((sum, r) => sum + Number(r.hygiene || 0), 0) / total;
  const speedPct = Math.min(100, Math.max(0, (avgSpeed / 5) * 100)).toFixed(0);
  const hygienePct = Math.min(100, Math.max(0, (avgHygiene / 5) * 100)).toFixed(0);

  return `
    <div class="review-summary-card">
      <div class="review-summary-overall">
        <div class="review-summary-score">
          <i data-lucide="star" class="icon-md review-star-icon"></i>
          <strong>${avgStars}</strong>
        </div>
        <span class="review-summary-count">Từ ${total} đánh giá</span>
      </div>
      <div class="review-summary-bars">
        <div class="review-bar-row">
          <span class="review-bar-label">Tốc độ</span>
          <div class="review-bar-track"><span class="review-bar-fill" style="width:${speedPct}%"></span></div>
          <span class="review-bar-val">${avgSpeed.toFixed(1)}/5</span>
        </div>
        <div class="review-bar-row">
          <span class="review-bar-label">Vệ sinh</span>
          <div class="review-bar-track"><span class="review-bar-fill" style="width:${hygienePct}%"></span></div>
          <span class="review-bar-val">${avgHygiene.toFixed(1)}/5</span>
        </div>
      </div>
    </div>`;
}

function renderReview(r) {
  const authorName = formatReviewAuthor(r.author, r.id || r.createdAt || r.text);
  const fullDate = formatDate(r.createdAt);
  const stars = Number.isFinite(Number(r.stars)) ? Number(r.stars).toFixed(1) : "–";

  return `<article class="review-card">
    <div class="review-card-head">
      <div class="review-author-wrap">
        ${reviewAvatar(authorName)}
        <div class="review-author-meta">
          <div class="review-author-line">
            <span class="review-author-name">${escapeHtml(authorName)}</span>
          </div>
          <time class="review-time" datetime="${escapeHtml(r.createdAt)}" title="${escapeHtml(fullDate)}">${escapeHtml(timeAgo(r.createdAt) || fullDate)}</time>
        </div>
      </div>
      <span class="review-rating-pill" aria-label="Đánh giá ${stars} trên 5 sao">
        <i data-lucide="star" class="icon-xs review-star-icon"></i>
        <span>${stars}</span>
      </span>
    </div>
    <p class="review-body">${escapeHtml(r.text)}</p>
    ${r.photo ? `<button type="button" class="photo-button" data-zoom="${escapeHtml(r.photo)}" data-alt="Ảnh đánh giá"><img src="${escapeHtml(r.photo)}" alt="Ảnh đánh giá" loading="lazy" /></button>` : ""}
    <div class="review-metrics">
      <span class="review-metric-chip"><i data-lucide="zap" class="icon-xs"></i> Tốc độ ${r.speed}/5</span>
      <span class="review-metric-chip"><i data-lucide="sparkles" class="icon-xs"></i> Vệ sinh ${r.hygiene}/5</span>
    </div>
  </article>`;
}

function bindZoom() {
  els.detail.querySelectorAll("[data-zoom]").forEach((button) => {
    button.onclick = () => openLightbox(button.dataset.zoom, button.dataset.alt);
  });
}

async function reviewPhoto(file) {
  if (!file) return null;
  if (!String(file.type || "").startsWith("image/")) throw new Error("Vui lòng chọn tệp hình ảnh.");

  const readAsDataUrl = (blob) => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Không đọc được ảnh."));
    reader.readAsDataURL(blob);
  });

  if (["image/jpeg", "image/png", "image/webp"].includes(file.type) && file.size <= 240000) {
    return readAsDataUrl(file);
  }

  const rawUrl = await readAsDataUrl(file);
  const img = await new Promise((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("Không xử lý được định dạng ảnh này."));
    el.src = rawUrl;
  });

  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  let maxSide = 1200;
  for (let pass = 0; pass < 3; pass++) {
    const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.7, 0.55, 0.4]) {
      const dataUrl = canvas.toDataURL("image/jpeg", quality);
      const byteLen = Math.floor((dataUrl.length - "data:image/jpeg;base64,".length) * 0.75);
      if (byteLen <= 240000) return dataUrl;
    }
    maxSide = Math.round(maxSide * 0.65);
  }
  throw new Error("Ảnh quá lớn, vui lòng chọn ảnh nhẹ hơn.");
}

function openReviewModal(shop, onSuccess) {
  if (!state.user) {
    showToast("Vui lòng đăng nhập để gửi đánh giá.");
    openAuthModal("login", () => openReviewModal(shop, onSuccess));
    return;
  }
  const scores = { stars: 5, speed: 5, hygiene: 5 };
  const rows = [
    ["stars", "Số sao"],
    ["speed", "Tốc độ"],
    ["hygiene", "Vệ sinh"]
  ];

  els.reviewModal.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow"><i data-lucide="star" class="icon-xs"></i> Đánh giá quán</p>
          <h3>${escapeHtml(shop.name)}</h3>
        </div>
        <button type="button" class="icon-btn" id="close-review-modal"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <form id="review-form" class="form-stack">
        <div class="star-picker-list">
          ${rows.map(([key, label]) => `
            <div class="star-picker-row" data-key="${key}">
              <span class="star-picker-label">${label}</span>
              <div class="star-picker-stars" role="radiogroup" aria-label="${label}">
                ${[1, 2, 3, 4, 5].map((n) => `
                  <button type="button" class="star-btn active" data-val="${n}" aria-label="${n} sao">
                    <i data-lucide="star" class="icon-md"></i>
                  </button>
                `).join("")}
              </div>
              <span class="star-picker-val" data-val-label="${key}">5/5</span>
            </div>
          `).join("")}
        </div>
        <div class="input-field">
          <label for="rv-text">Nhận xét của bạn</label>
          <textarea id="rv-text" class="review-textarea" rows="3" minlength="5" placeholder="Chia sẻ trải nghiệm của bạn (tối thiểu 5 ký tự)..." required></textarea>
        </div>
        <div class="input-field">
          <span>Ảnh đánh giá (tuỳ chọn)</span>
          <input id="rv-photo" type="file" accept="image/*" class="sr-only-input" />
          <label for="rv-photo" class="photo-upload-box" id="rv-photo-box">
            <span class="photo-upload-icon" id="rv-photo-preview"><i data-lucide="image-plus" class="icon-md"></i></span>
            <span class="photo-upload-text">
              <strong id="rv-photo-name">Chọn ảnh từ máy</strong>
              <small id="rv-photo-hint" hidden></small>
            </span>
            <button type="button" class="photo-upload-clear" id="rv-photo-clear" hidden aria-label="Bỏ chọn ảnh"><i data-lucide="x" class="icon-xs"></i></button>
          </label>
        </div>
        <button type="submit" class="btn-primary btn-lg" id="rv-submit-btn">Gửi đánh giá</button>
      </form>
    </div>
  `;
  els.reviewModal.showModal();
  renderIcons();
  $("#close-review-modal").onclick = () => els.reviewModal.close();

  const photoInput = $("#rv-photo");
  const photoPreview = $("#rv-photo-preview");
  const photoName = $("#rv-photo-name");
  const photoHint = $("#rv-photo-hint");
  const photoClear = $("#rv-photo-clear");
  const photoBox = $("#rv-photo-box");

  function resetPhotoPicker() {
    photoInput.value = "";
    photoBox.classList.remove("has-file");
    photoPreview.innerHTML = `<i data-lucide="image-plus" class="icon-md"></i>`;
    photoName.textContent = "Chọn ảnh từ máy";
    photoHint.textContent = "";
    photoHint.hidden = true;
    photoClear.hidden = true;
    renderIcons();
  }

  photoInput.onchange = () => {
    const file = photoInput.files?.[0];
    if (!file) return resetPhotoPicker();
    photoBox.classList.add("has-file");
    photoName.textContent = file.name;
    photoHint.textContent = `${Math.max(1, Math.round(file.size / 1024))} KB`;
    photoHint.hidden = false;
    photoClear.hidden = false;
    const reader = new FileReader();
    reader.onload = () => {
      photoPreview.innerHTML = `<img src="${reader.result}" alt="Xem trước ảnh" />`;
    };
    reader.readAsDataURL(file);
  };

  photoClear.onclick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    resetPhotoPicker();
  };

  els.reviewModal.querySelectorAll(".star-picker-row").forEach((row) => {
    const key = row.dataset.key;
    const buttons = row.querySelectorAll(".star-btn");
    const valLabel = row.querySelector(`[data-val-label="${key}"]`);
    buttons.forEach((btn) => {
      btn.onclick = () => {
        const val = Number(btn.dataset.val);
        scores[key] = val;
        buttons.forEach((b) => b.classList.toggle("active", Number(b.dataset.val) <= val));
        valLabel.textContent = `${val}/5`;
      };
    });
  });

  $("#review-form").onsubmit = async (e) => {
    e.preventDefault();
    const submitBtn = $("#rv-submit-btn");
    if (submitBtn.disabled) return;
    submitBtn.disabled = true;
    const prevText = submitBtn.textContent;
    submitBtn.textContent = "Đang gửi...";
    try {
      const res = await api(`/api/restaurants/${shop.id}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          stars: scores.stars,
          speed: scores.speed,
          hygiene: scores.hygiene,
          text: $("#rv-text").value.trim(),
          photo: await reviewPhoto($("#rv-photo").files[0])
        })
      });
      els.reviewModal.close();
      if (res.review && onSuccess) onSuccess(res.review);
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

async function openVoteFromDetailModal(shop) {
  els.statusModal.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow"><i data-lucide="vote" class="icon-xs"></i> Bình chọn cho nhóm</p>
          <h3>${escapeHtml(shop.name)}</h3>
        </div>
        <button type="button" class="icon-btn" id="close-vote-modal"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <div id="vote-modal-body"><p class="card-sub">Đang tải danh sách nhóm của bạn...</p></div>
    </div>
  `;
  els.statusModal.showModal();
  renderIcons();
  $("#close-vote-modal").onclick = () => els.statusModal.close();

  const savedList = loadMyGroups();
  const merged = new Map();
  if (state.user) {
    try {
      const mineRes = await api("/api/groups/mine");
      for (const item of mineRes.groups || []) {
        merged.set(item.code, {
          code: item.code,
          memberId: item.member?.id || null,
          guestToken: item.member?.guestToken || null
        });
      }
    } catch {}
  }
  for (const item of savedList) {
    if (!merged.has(item.code)) {
      merged.set(item.code, {
        code: item.code,
        memberId: item.memberId || null,
        guestToken: item.guestToken || null
      });
    }
  }
  if (state.session?.code && !merged.has(state.session.code)) {
    merged.set(state.session.code, {
      code: state.session.code,
      memberId: state.session.memberId || null,
      guestToken: state.session.guestToken || null
    });
  }

  const entries = [...merged.values()];
  const fetched = await Promise.allSettled(entries.map((e) => api(`/api/groups/${e.code}`)));
  const openGroups = [];
  fetched.forEach((res, idx) => {
    if (res.status === "rejected" && isUnavailableRoom(res.reason)) forgetMyGroup(entries[idx].code);
    if (res.status !== "fulfilled" || !res.value || res.value.status !== "open") return;
    const g = res.value;
    const entry = entries[idx];
    const matched = state.user ? g.members?.find((m) => m.userId === state.user.id) : null;
    const memberId = matched?.id || entry.memberId;
    if (!memberId && !entry.guestToken) return;
    openGroups.push({ group: g, memberId, guestToken: entry.guestToken || null });
  });

  const bodyEl = $("#vote-modal-body");
  if (!bodyEl) return;
  if (!openGroups.length) {
    bodyEl.innerHTML = `
      <div class="my-groups-empty">
        <p class="card-sub">Bạn chưa có phòng nhóm nào đang bình chọn.</p>
        <button type="button" class="btn-primary" id="vote-go-group">Đi tới Nhóm ăn</button>
      </div>
    `;
    $("#vote-go-group").onclick = () => {
      els.statusModal.close();
      els.detail.close();
      switchTab("group");
    };
    return;
  }

  function renderRows() {
    bodyEl.innerHTML = `
      <div class="members-modal-list">
        ${openGroups.map(({ group: g, memberId }) => {
          const myVote = g.votes.find((v) => v.memberId === memberId);
          const ids = new Set(myVote?.restaurantIds || []);
          const isVoted = ids.has(shop.id);
          return `
            <div class="vote-group-row">
              <div class="vote-group-info">
                <strong>${escapeHtml(g.name)}</strong>
                <span class="card-sub">Mã ${escapeHtml(g.code)} · ${g.members.length} thành viên</span>
              </div>
              <button type="button" class="${isVoted ? "btn-secondary" : "btn-vote"}" data-pick-group="${escapeHtml(g.code)}">
                <i data-lucide="${isVoted ? "check" : "vote"}" class="icon-xs"></i>
                <span>${isVoted ? "Đã chọn" : "Bình chọn"}</span>
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;
    renderIcons();
    bodyEl.querySelectorAll("[data-pick-group]").forEach((btn) => {
      btn.onclick = async () => {
        const item = openGroups.find((x) => x.group.code === btn.dataset.pickGroup);
        if (!item || btn.disabled) return;
        btn.disabled = true;
        const g = item.group;
        const myVote = g.votes.find((v) => v.memberId === item.memberId);
        const ids = new Set(myVote?.restaurantIds || []);
        const isVoted = ids.has(shop.id);
        const nextIds = isVoted ? [...ids].filter((id) => id !== shop.id) : [...ids, shop.id];
        try {
          const creds = item.guestToken ? { guestToken: item.guestToken } : { memberId: item.memberId };
          const updated = await api(`/api/groups/${g.code}/votes`, {
            method: "POST",
            body: JSON.stringify({ ...creds, restaurantIds: nextIds })
          });
          item.group = updated;
          if (state.session?.code === g.code) {
            state.session.group = updated;
            saveJson(SESSION_KEY, state.session);
            if (state.tab === "group") renderGroupPanel();
          }
          renderRows();
          showToast(isVoted ? `Đã bỏ chọn ở nhóm ${g.name}` : `Đã bình chọn cho nhóm ${g.name}!`);
        } catch (err) {
          showToast(err.message);
        } finally {
          btn.disabled = false;
        }
      };
    });
  }
  renderRows();
}

async function openDetail(id, showSpeedReviews = false, preview = false) {
  const previewTour = preview ? state.tour : null;
  const buildingId = effectiveBuildingId();
  const params = new URLSearchParams({
    building: buildingId,
    returnBuilding: buildingId,
    nextClassAt: new Date(els.nextClass.value).toISOString()
  });
  const data = await api(`/api/restaurants/${id}?${params}`);
  if (preview && previewTour !== state.tour) return;
  const shop = data.restaurant;
  const ci = crowdInfo(shop.crowd);
  const speedReviews = shop.reviews.filter((r) => /nhanh|chậm|chờ|lâu|lên món|bê món|ra món/i.test(r.text));

  els.detail.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow">${escapeHtml(shop.category)}</p>
          <h3>${escapeHtml(shop.name)}</h3>
        </div>
        <button type="button" class="icon-btn" id="close-detail" aria-label="Đóng"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      <div class="detail-facts">
        <p class="card-sub">${escapeHtml(shop.address)}</p>
        <p class="card-sub">
          <i data-lucide="star" class="icon-xs"></i> <strong>${shop.rating || "–"}</strong>/5 từ ${shop.reviewCount} đánh giá
          ${shop.speed ? ` · Tốc độ ${shop.speed}/5 · Vệ sinh ${shop.hygiene}/5` : ""}
        </p>
        <p class="card-sub detail-crowd">${crowdBadge(shop)}${ci ? ` ${escapeHtml(ci.hint)}` : " Chủ quán chưa cập nhật tình hình"}</p>
      </div>
      <button type="button" class="detail-cover" id="detail-cover" aria-label="Phóng to ảnh quán">
        <img src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" />
      </button>

      <div class="detail-actions-4 ${ownedShop(shop.id) ? "" : "no-status"}">
        <a class="btn-secondary" href="${escapeHtml(shop.mapsUrl)}" target="_blank" rel="noopener"><i data-lucide="map-pin" class="icon-xs"></i> Chỉ đường</a>
        ${ownedShop(shop.id) ? `<button type="button" class="btn-primary" id="detail-report-status"><i data-lucide="activity" class="icon-xs"></i> Cập nhật tình hình</button>` : ""}
        <button type="button" class="btn-secondary" id="detail-open-review"><i data-lucide="star" class="icon-xs"></i> Đánh giá</button>
        <button type="button" class="btn-secondary" id="detail-open-vote"><i data-lucide="vote" class="icon-xs"></i> Bình chọn</button>
      </div>

      <div class="menu-section-head">
        <h4 style="margin:0">Thực đơn</h4>
        <input type="file" id="menu-photo-input" accept="image/*" class="sr-only-input" />
        <button type="button" class="btn-upload-menu" id="detail-upload-menu"><i data-lucide="camera" class="icon-xs"></i> Tải ảnh thực đơn</button>
      </div>
      <div id="detail-menu-photos">${renderMenuPhotos(shop.menuPhotos)}</div>
      ${renderMenu(shop)}
      <h4 id="detail-review-count" class="review-section-title">Đánh giá gần đây <span class="review-count-badge">${shop.reviews.length}</span></h4>
      <div id="detail-review-summary">${renderReviewSummary(shop.reviews)}</div>
      <div class="review-list" id="detail-reviews">
        ${renderReviews(shop.reviews, INITIAL_VISIBLE_REVIEWS)}
      </div>
      <div id="detail-reviews-more"></div>
    </div>
  `;
  if (!els.detail.open) {
    if (preview) {
      els.detail.dataset.tourPreview = "true";
      els.detail.show();
    } else {
      els.detail.showModal();
    }
  }
  renderIcons();
  if (preview) return;
  let visibleReviewsCount = INITIAL_VISIBLE_REVIEWS;
  function renderReviewArea() {
    $("#detail-review-count").innerHTML = `Đánh giá gần đây <span class="review-count-badge">${shop.reviews.length}</span>`;
    $("#detail-review-summary").innerHTML = renderReviewSummary(shop.reviews);
    $("#detail-reviews").innerHTML = renderReviews(shop.reviews, visibleReviewsCount);
    const moreWrap = $("#detail-reviews-more");
    if (shop.reviews.length > visibleReviewsCount) {
      const remaining = shop.reviews.length - visibleReviewsCount;
      moreWrap.innerHTML = `<button type="button" class="btn-reviews-more" id="reviews-more-btn"><span>Xem thêm bình luận (còn ${remaining})</span><i data-lucide="chevron-down" class="icon-sm"></i></button>`;
      $("#reviews-more-btn").onclick = () => {
        visibleReviewsCount += REVIEWS_PAGE_SIZE;
        renderReviewArea();
      };
    } else if (shop.reviews.length > INITIAL_VISIBLE_REVIEWS) {
      moreWrap.innerHTML = `<button type="button" class="btn-reviews-more" id="reviews-collapse-btn"><span>Thu gọn</span><i data-lucide="chevron-up" class="icon-sm"></i></button>`;
      $("#reviews-collapse-btn").onclick = () => {
        visibleReviewsCount = INITIAL_VISIBLE_REVIEWS;
        renderReviewArea();
      };
    } else {
      moreWrap.innerHTML = "";
    }
    bindZoom();
    renderIcons();
  }
  renderReviewArea();
  $("#close-detail").onclick = () => els.detail.close();
  $("#detail-cover").onclick = () => openLightbox(shop.image, shop.name);
  if ($("#jump-speed-reviews")) {
    $("#jump-speed-reviews").onclick = () => {
      $("#detail-reviews").innerHTML = speedReviews.length
        ? renderReviews(speedReviews, true)
        : `<p class="card-sub">Chưa có nhận xét nào nói về tốc độ phục vụ.</p>`;
      $("#detail-review-count").textContent = `Nhận xét về tốc độ phục vụ (${speedReviews.length})`;
      bindZoom();
      $("#detail-review-count").scrollIntoView({ behavior: "smooth", block: "start" });
    };
    if (showSpeedReviews) $("#jump-speed-reviews").click();
  }
  if ($("#detail-report-status")) $("#detail-report-status").onclick = () => {
    els.detail.close();
    openStatusModal(shop.id);
  };
  $("#detail-open-review").onclick = () => {
    openReviewModal(shop, (newReview) => {
      shop.reviews.unshift(newReview);
      renderReviewArea();
    });
  };
  $("#detail-open-vote").onclick = () => {
    openVoteFromDetailModal(shop);
  };
  const menuPhotoInput = $("#menu-photo-input");
  $("#detail-upload-menu").onclick = () => {
    if (!state.user) {
      showToast("Vui lòng đăng nhập để tải ảnh thực đơn.");
      openAuthModal("login", () => openDetail(shop.id));
      return;
    }
    menuPhotoInput.click();
  };
  menuPhotoInput.onchange = async () => {
    const file = menuPhotoInput.files?.[0];
    if (!file) return;
    const btn = $("#detail-upload-menu");
    const prevHtml = btn.innerHTML;
    btn.disabled = true;
    btn.textContent = "Đang tải...";
    try {
      const photo = await reviewPhoto(file);
      const res = await api(`/api/restaurants/${shop.id}/menu-photos`, {
        method: "POST",
        body: JSON.stringify({ photo })
      });
      if (res.menuPhoto) {
        if (!Array.isArray(shop.menuPhotos)) shop.menuPhotos = [];
        shop.menuPhotos.unshift(res.menuPhoto);
        $("#detail-menu-photos").innerHTML = renderMenuPhotos(shop.menuPhotos);
        bindZoom();
      }
      showToast("Đã tải ảnh thực đơn lên!");
    } catch (err) {
      const msg = err.message === "Not found" ? "Server chưa cập nhật route mới, hãy khởi động lại npm start." : err.message;
      $("#detail-menu-photos").insertAdjacentHTML("beforeend", `<p class="card-sub" style="color:var(--danger);margin:6px 0">${escapeHtml(msg)}</p>`);
      showToast(msg);
    } finally {
      menuPhotoInput.value = "";
      btn.disabled = false;
      btn.innerHTML = prevHtml;
      renderIcons();
    }
  };
}

function openResetPasswordModal(token) {
  els.forgotModal.innerHTML = `<div class="modal-content">
    <div class="modal-head"><h3>Đặt mật khẩu mới</h3><button type="button" class="icon-btn" id="close-reset">×</button></div>
    <form id="reset-form" class="form-stack">
      <label class="input-field">Mật khẩu mới<input type="password" id="reset-password" minlength="6" required autocomplete="new-password"></label>
      <label class="input-field">Xác nhận mật khẩu<input type="password" id="reset-confirm" minlength="6" required autocomplete="new-password"></label>
      <button class="btn-primary" type="submit">Đổi mật khẩu</button>
      <p id="reset-msg" class="card-sub"></p>
    </form></div>`;
  els.forgotModal.showModal();
  $("#close-reset").onclick = () => els.forgotModal.close();
  $("#reset-form").onsubmit = async e => {
    e.preventDefault();
    const password = $("#reset-password").value;
    if (password !== $("#reset-confirm").value) {
      $("#reset-msg").textContent = "Mật khẩu xác nhận chưa khớp.";
      return;
    }
    try {
      await api("/api/auth/reset-password", { method: "POST", body: JSON.stringify({ token, newPassword: password }) });
      state.user = null;
      state.session = {};
      saveJson(SESSION_KEY, {});
      renderAuthUI();
      els.forgotModal.close();
      showLanding(true);
      showToast("Đã đổi mật khẩu. Vui lòng đăng nhập lại.");
    } catch (err) { $("#reset-msg").textContent = err.message; }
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

function renderChristmasSetting() {
  const isEn = state.lang === "en";
  return `<div class="settings-row">
    <div>
      <strong id="setting-christmas-label">${isEn ? "Christmas theme" : "Giao diện Noel"}</strong>
      <div class="card-sub">${isEn ? "Seasonal decorations" : "Trang trí mùa Giáng sinh"}</div>
    </div>
    <button type="button" id="setting-christmas" class="toggle-switch ${state.christmas ? "is-on" : ""}"
      role="switch" aria-checked="${state.christmas}" aria-labelledby="setting-christmas-label">
      <span class="toggle-thumb" aria-hidden="true"></span>
    </button>
  </div>`;
}

function bindChristmasSetting() {
  $("#setting-christmas").onclick = event => {
    applyChristmasTheme(!state.christmas);
    event.currentTarget.classList.toggle("is-on", state.christmas);
    event.currentTarget.setAttribute("aria-checked", String(state.christmas));
  };
}

function renderGuideSettings() {
  const isEn = state.lang === "en";
  return `
    <div class="settings-row">
      <div><strong>${isEn ? "Explore guide" : "Hướng dẫn tìm quán"}</strong>
        <div class="card-sub">${isEn ? "Schedule, recommendations and menu" : "Lịch học, gợi ý quán và thực đơn"}</div>
      </div>
      <button type="button" class="btn-secondary" id="acc-guide-explore">${isEn ? "Replay" : "Xem lại"}</button>
    </div>
    <div class="settings-row">
      <div><strong>${isEn ? "Group guide" : "Hướng dẫn nhóm ăn"}</strong>
        <div class="card-sub">${isEn ? "Create rooms, vote and confirm" : "Tạo phòng, bình chọn và chốt quán"}</div>
      </div>
      <button type="button" class="btn-secondary" id="acc-guide-group">${isEn ? "Replay" : "Xem lại"}</button>
    </div>`;
}

function bindGuideSettings() {
  $("#acc-guide-explore").onclick = () => openGuideModal("explore");
  $("#acc-guide-group").onclick = () => openGuideModal("group");
}

function renderAccountPanel() {
  if (!state.user) {
    els.accountPanel.innerHTML = `
      <div class="panel-card">
        <h2>Tài khoản của bạn</h2>
        <p class="card-sub">Đăng nhập để lưu đánh giá và rủ bạn bè đặt quán chung.</p>
        <div class="card-actions" style="margin-top:12px">
          <button type="button" class="btn-primary" id="acc-login">Đăng nhập</button>
          <button type="button" class="btn-secondary" id="acc-register">Đăng ký</button>
        </div>
      </div>
      <div class="panel-card">
        <h3>Cài đặt</h3>
        ${renderChristmasSetting()}
        ${renderGuideSettings()}
      </div>
    `;
    $("#acc-login").onclick = () => openAuthModal("login");
    $("#acc-register").onclick = () => openAuthModal("register");
    bindChristmasSetting();
    bindGuideSettings();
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
    ${state.user.ownedRestaurants?.length ? `
    <div class="panel-card" id="owner-panel">
      <h3 style="margin-bottom:4px">${isEn ? "My restaurant" : "Quán của tôi"}</h3>
      <p class="card-sub">${isEn ? "Students see your update for 60 minutes." : "Sinh viên thấy cập nhật của bạn trong 60 phút."}</p>
      ${state.user.ownedRestaurants.map((shop) => `
        <div class="settings-row">
          <strong>${escapeHtml(shop.name)}</strong>
          <button type="button" class="btn-primary" data-status="${escapeHtml(shop.id)}" style="flex-shrink:0">${isEn ? "Update" : "Cập nhật"}</button>
        </div>`).join("")}
    </div>` : ""}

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
      ${renderChristmasSetting()}
      ${renderGuideSettings()}
    </div>

    <div class="panel-card">
      <button type="button" class="btn-secondary" id="acc-logout" style="width:100%;color:var(--danger);border-color:var(--danger-soft)">
        <i data-lucide="log-out" class="icon-sm"></i>
        <span>${isEn ? "Sign out" : "Đăng xuất"}</span>
      </button>
    </div>
  `;
  renderIcons();

  els.accountPanel.querySelectorAll("[data-status]").forEach((btn) => {
    btn.onclick = () => openStatusModal(btn.dataset.status);
  });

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

  bindChristmasSetting();
  bindGuideSettings();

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
  updateThemeColor();
}

function applyChristmasTheme(enabled) {
  state.christmas = Boolean(enabled);
  localStorage.setItem(CHRISTMAS_KEY, state.christmas ? "on" : "off");
  document.documentElement.toggleAttribute("data-christmas", state.christmas);
  updateThemeColor();
}

function updateThemeColor() {
  const color = state.theme === "dark" ? "#111827" : state.christmas ? "#176848" : "#059669";
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
}

function applyLanguage(lang) {
  state.lang = lang === "en" ? "en" : "vi";
  localStorage.setItem(LANG_KEY, state.lang);
  const dict = I18N[state.lang];
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (dict[key]) el.textContent = dict[key];
  });
  if ($("#search-input")) $("#search-input").placeholder = dict.search_ph;
  for (const [id, label] of [
    ["help-explore-btn", state.lang === "en" ? "Explore guide" : "Hướng dẫn tìm quán"],
    ["help-group-btn", state.lang === "en" ? "Group guide" : "Hướng dẫn nhóm ăn"]
  ]) {
    const button = document.getElementById(id);
    if (button) { button.title = label; button.setAttribute("aria-label", label); }
  }
}

const TOUR_STEPS = {
  explore: [
    { view: "explore", target: ".class-pick", location: ["Tìm quán › Lịch học", "Explore › Class schedule"], title: ["Khai báo giờ học", "Set your class time"], description: ["Chọn tòa đang học, tòa học tiếp theo và giờ vào lớp. App tự trừ thời gian đi, chờ, ăn và về, cộng 8 phút dự phòng.", "Choose your current and next building and class time. The app accounts for walking, waiting, eating and an 8-minute buffer."] },
    { view: "explore", target: "#list .card .card-verdict", location: ["Tìm quán › Quán gợi ý", "Explore › Recommendations"], title: ["Xem quán nào kịp giờ", "See which places fit"], description: ["Mỗi thẻ cho biết về lớp còn dư bao nhiêu phút và nên gọi món gì. Dùng Bộ lọc nếu cần chỉnh giá hoặc khoảng cách.", "Each card shows your spare minutes and what to order. Use Filters to adjust price or distance."] },
    { view: "detail", target: "#detail .menu-item", location: ["Tìm quán › Chi tiết quán › Thực đơn", "Explore › Restaurant › Menu"], title: ["Chọn món kịp giờ", "Pick a dish that fits"], description: ["Bấm vào thẻ quán để xem từng món có nhãn Kịp giờ, Sát giờ hoặc Không kịp, cùng giá, đánh giá và chỉ đường. Bấm dấu ? ở góc dưới bên phải tab Tìm quán để xem lại.", "Open a restaurant to see whether each dish fits your break, plus prices, reviews and directions. Replay with the question mark at the bottom right of Explore."] },
  ],
  group: [
    { view: "create", target: "#create-group-form button[type=submit]", location: ["Nhóm ăn › Tạo / Vào phòng", "Group Lunch › Create / Join"], title: ["Rủ bạn ăn cùng", "Invite friends"], description: ["Đăng nhập, tạo phòng ở tab Nhóm ăn rồi gửi link mời. Bạn bè chỉ cần nhập tên, không cần tài khoản.", "Sign in, create a room in Group Lunch and share the link. Friends only need to enter a name."] },
    { view: "room", target: "[data-vote]:not([data-unvote])", location: ["Nhóm ăn › Phòng › Chọn quán", "Group Lunch › Room › Vote"], title: ["Bình chọn quán", "Vote for restaurants"], description: ["Danh sách chỉ gồm quán hợp với cả nhóm. Mỗi người chọn được nhiều quán và đổi phiếu trước khi chốt. Phòng này là minh họa.", "The list only shows places that suit the group. Vote for several and change your mind before it closes. This room is a preview."] },
    { view: "room", target: "#confirm-group", location: ["Nhóm ăn › Phòng › Kết quả", "Group Lunch › Room › Results"], title: ["Chốt quán và đi ăn", "Confirm and go"], description: ["Trưởng nhóm bấm Chốt địa điểm để cả nhóm nhận chỉ đường. Sau bữa ăn, bấm Ăn xong để kết thúc phòng. Xem lại hướng dẫn bằng dấu ? ở góc dưới bên phải.", "The host confirms the restaurant and everyone gets directions. After eating, the host closes the room. Replay with the question mark at the bottom right."] }
  ]
};

function tourVisibleTarget(selector) {
  return [...document.querySelectorAll(selector)].find(el => el.getClientRects().length && el.getBoundingClientRect().width > 0);
}

function deadlineText(deadlineMs, isHost) {
  const left = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
  if (left <= 0) {
    return isHost
      ? `<i data-lucide="bell-ring" class="icon-xs"></i> <span><strong>Đã hết hạn bình chọn.</strong> Bạn là trưởng nhóm, hãy bấm "Chốt địa điểm" để cả nhóm xuất phát.</span>`
      : `<i data-lucide="lock" class="icon-xs"></i> <span><strong>Đã hết hạn bình chọn.</strong> Đang chờ trưởng nhóm chốt quán.</span>`;
  }
  return `<i data-lucide="timer" class="icon-xs"></i> <span>Còn <strong class="deadline-clock">${clockText(left)}</strong> để bình chọn</span>`;
}

function clockText(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function tickVoteDeadline() {
  const box = document.getElementById("deadline-box");
  if (state.tour || !box || state.tab !== "group") return;
  const deadlineMs = Number(box.dataset.deadline);
  if (deadlineMs <= Date.now()) {
    if (!box.classList.contains("is-expired")) renderGroupPanel();
    return;
  }
  const clock = box.querySelector(".deadline-clock");
  if (clock) clock.textContent = clockText(Math.floor((deadlineMs - Date.now()) / 1000));
}

function tourSetInert(value) {
  for (const el of [els.topbar, els.appMain, els.bottomNav, els.filtersPanel, els.detail]) {
    el.inert = value;
  }
}

function positionTour() {
  const tour = state.tour;
  if (!tour || !els.guideModal.matches(":popover-open")) return;
  const target = tourVisibleTarget(tour.travelTarget || tour.steps[tour.index].target);
  const frame = $(".tour-frame");
  const panel = $(".tour-panel");
  const pointer = $(".tour-pointer");
  const label = $("#tour-travel-label");
  const padding = 7;
  const bounds = target?.getBoundingClientRect();
  const container = target?.closest("dialog.sheet-modal")?.getBoundingClientRect();
  const rect = bounds ? {
    left: Math.max(4, bounds.left - padding, container?.left ?? 4),
    top: Math.max(4, bounds.top - padding, container?.top ?? 4),
    right: Math.min(innerWidth - 4, bounds.right + padding, container?.right ?? innerWidth),
    bottom: Math.min(innerHeight - 4, bounds.bottom + padding, container?.bottom ?? innerHeight)
  } : null;
  const visible = rect && rect.right > rect.left && rect.bottom > rect.top;
  frame.hidden = !visible;
  els.guideModal.classList.toggle("tour-target-offscreen", !visible);
  pointer.hidden = true;
  label.hidden = !visible || !tour.travelLabel;
  if (!label.hidden) {
    label.textContent = tour.travelLabel;
    const labelLeft = Math.max(12, Math.min(innerWidth - label.offsetWidth - 12, (rect.left + rect.right - label.offsetWidth) / 2));
    const labelTop = rect.bottom + label.offsetHeight + 12 <= innerHeight ? rect.bottom + 9 : Math.max(8, rect.top - label.offsetHeight - 9);
    Object.assign(label.style, { left: labelLeft + "px", top: labelTop + "px" });
  }
  if (visible) {
    Object.assign(frame.style, { left: rect.left + "px", top: rect.top + "px",
      width: rect.right - rect.left + "px", height: rect.bottom - rect.top + "px" });
  }
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const margin = 12;
  const gap = 26;
  let left = margin;
  let top = Math.max(margin, (innerHeight - height) / 2);
  if (visible) {
    left = Math.max(margin, Math.min(innerWidth - width - margin, (rect.left + rect.right - width) / 2));
    const below = innerHeight - rect.bottom - gap - margin;
    const above = rect.top - gap - margin;
    top = below >= height || below >= above ? rect.bottom + gap : rect.top - height - gap;
    top = Math.max(margin, Math.min(innerHeight - height - margin, top));
  }
  Object.assign(panel.style, { left: left + "px", top: top + "px" });
  if (visible && !tour.travelLabel && !tour.scrolling && !tour.busy) {
    const panelBelow = top >= rect.bottom;
    const distance = panelBelow ? top - rect.bottom : rect.top - top - height;
    if (distance >= 12) {
      const arrowHeight = Math.min(22, distance - 5);
      const center = Math.max(left + 14, rect.left + 10, Math.min(left + width - 14, rect.right - 10, (rect.left + rect.right) / 2));
      pointer.hidden = false;
      pointer.dataset.direction = panelBelow ? "up" : "down";
      Object.assign(pointer.style, {
        left: center - 9 + "px",
        top: (panelBelow ? rect.bottom + 3 : rect.top - arrowHeight - 3) + "px",
        height: arrowHeight + "px"
      });
    }
  }
}

function tourPreviewRoom(shops) {
  const first = shops[0];
  return {
    memberId: "tour-host",
    group: { code: "DEMO", name: "Nhóm ăn minh họa", status: "open", hostId: "tour-host",
      lunchStart: "11:30", lunchEnd: "13:00", votingClosed: false,
      voteDeadline: new Date(Date.now() + 15 * 60000).toISOString(),
      members: [{ id: "tour-host", name: "Bạn" }, { id: "tour-friend", name: "Bạn bè" }],
      votes: first ? [{ memberId: "tour-host", restaurantIds: [first.id] }] : [],
      tally: first ? [{ restaurantId: first.id, name: first.name, votes: 1 }] : [],
      recommendations: shops.slice(0, 3), winner: null
    }
  };
}

async function prepareTourView(step, tour) {
  if (tour.previousIndex >= 0 && tour.steps[tour.previousIndex].view === step.view) return;
  if (els.detail.open) els.detail.close();
  delete els.detail.dataset.tourPreview;
  els.filtersPanel.hidden = true;
  if (step.view === "landing") {
    showLanding(true);
  } else if (step.view === "account") {
    switchTab("account", true);
  } else if (step.view === "room" || step.view === "create") {
    switchTab("group", true);
    await renderGroupPanel(step.view === "room" ? tourPreviewRoom(tour.shops) : {});
  } else {
    switchTab("explore", true);
    if (step.view === "filters") els.filtersPanel.hidden = false;
    if (step.view === "detail" && tour.shops[0]) {
      await openDetail(tour.shops[0].id, false, true);
    }
  }
}

async function scrollToTourTarget(target, tour, motion) {
  if (!motion) {
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    positionTour();
    return false;
  }
  tour.scrolling = true;
  els.guideModal.classList.add("tour-traveling");
  target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
  const start = performance.now();
  let last = target.getBoundingClientRect();
  let settled = 0;
  let moved = false;
  await new Promise(resolve => {
    function observe(now) {
      if (state.tour !== tour) return resolve();
      const current = target.getBoundingClientRect();
      if (Math.abs(current.top - last.top) > 0.5 || Math.abs(current.left - last.left) > 0.5) {
        moved = true;
        settled = 0;
      } else {
        settled += 1;
      }
      last = current;
      positionTour();
      if ((now - start > 100 && settled >= 5) || now - start > 850) return resolve();
      requestAnimationFrame(observe);
    }
    requestAnimationFrame(observe);
  });
  if (state.tour !== tour) return moved;
  target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
  tour.scrolling = false;
  els.guideModal.classList.remove("tour-traveling");
  positionTour();
  return moved;
}

async function showTourWaypoint(step, tour, direction, language) {
  const previous = tour.steps[tour.previousIndex];
  if (!previous || previous.view === step.view) return;
  let selector;
  let labels;
  if (step.view === "detail" && previous.view === "explore") {
    selector = "#list .card[data-detail] .card-title";
    labels = ["Mở chi tiết quán", "Open restaurant details"];
  } else if (step.view === "room" && previous.view === "create" && direction > 0) {
    selector = "#create-group-form button[type=submit]";
    labels = ["Tạo phòng minh họa", "Open preview room"];
  }
  const target = selector && tourVisibleTarget(selector);
  if (!target) return;
  tour.travelTarget = selector;
  tour.travelLabel = labels[language];
  await scrollToTourTarget(target, tour, true);
  if (state.tour !== tour) return;
  await $(".tour-halo").animate([
    { opacity: 0.9, transform: "scale(1)" },
    { opacity: 0, transform: "scale(1.08)" }
  ], { duration: 360, easing: "ease-out" }).finished.catch(() => {});
  tour.travelTarget = null;
  tour.travelLabel = null;
  $("#tour-travel-label").hidden = true;
}

function tourFrameGeometry(frame) {
  return {
    left: frame.style.left, top: frame.style.top,
    width: frame.style.width, height: frame.style.height
  };
}

async function showTourStep(index) {
  const tour = state.tour;
  if (!tour || tour.busy || !tour.steps[index]) return;
  tour.busy = true;
  const overlay = els.guideModal;
  const panel = $(".tour-panel");
  const frame = $(".tour-frame");
  const alreadyOpen = overlay.matches(":popover-open");
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const direction = index < tour.previousIndex ? -1 : 1;
  let previousFrame = alreadyOpen && !frame.hidden ? tourFrameGeometry(frame) : null;
  const step = tour.steps[index];
  const language = state.lang === "en" ? 1 : 0;
  let exitAnimation;
  overlay.setAttribute("aria-busy", "true");
  try {
    if (alreadyOpen && motion) {
      exitAnimation = panel.animate([
        { opacity: 1, transform: "translateX(0)" },
        { opacity: 0, transform: `translateX(${-direction * 12}px)` }
      ], { duration: 120, easing: "ease-in", fill: "forwards" });
      await exitAnimation.finished.catch(() => {});
      if (state.tour !== tour) return;
    }

    if (alreadyOpen && motion) {
      await showTourWaypoint(step, tour, direction, language);
      if (state.tour !== tour) return;
      previousFrame = !frame.hidden ? tourFrameGeometry(frame) : null;
    }
    tour.index = index;
    await prepareTourView(step, tour);
    if (state.tour !== tour) return;
    $("#tour-location").textContent = step.location[language];
    $("#tour-title").textContent = step.title[language];
    $("#tour-description").textContent = step.description[language];
    $("#tour-progress").textContent = `${language ? "Step" : "Bước"} ${index + 1}/${tour.steps.length}`;
    $("#guide-prev-btn").textContent = language ? "Back" : "Quay lại";
    $("#guide-next-btn").textContent = language ? "Next" : "Tiếp theo";
    $("#guide-done-btn").textContent = language ? "Finish" : "Bắt đầu";
    $("#close-guide").textContent = language ? "Skip" : "Bỏ qua";
    $("#close-guide").setAttribute("aria-label", language ? "Skip guide" : "Bỏ qua hướng dẫn");
    $("#guide-prev-btn").disabled = index === 0;
    $("#guide-next-btn").hidden = index === tour.steps.length - 1;
    $("#guide-done-btn").hidden = index !== tour.steps.length - 1;
    const target = tourVisibleTarget(step.target);
    if (!target) {
      const next = index + direction;
      exitAnimation?.cancel();
      tour.busy = false;
      if (next >= 0 && next < tour.steps.length) return await showTourStep(next);
      finishTour();
      return;
    }
    tour.previousIndex = index;
    if (!alreadyOpen) overlay.showPopover();
    tourSetInert(true);
    const moved = await scrollToTourTarget(target, tour, motion && alreadyOpen);
    if (state.tour !== tour) return;
    positionTour();
    exitAnimation?.cancel();
    if (motion) {
      const animations = [
        panel.animate([
          { opacity: 0, transform: `translateX(${direction * 14}px) translateY(4px)` },
          { opacity: 1, transform: "translateX(0) translateY(0)" }
        ], { duration: 260, easing: "cubic-bezier(.2,.8,.2,1)" })
      ];
      animations.push($(".tour-halo").animate([
        { opacity: 0.8, transform: "scale(1)" },
        { opacity: 0, transform: "scale(1.07)" }
      ], { duration: 400, easing: "ease-out" }));
      if (previousFrame && !moved) {
        animations.push(frame.animate([previousFrame, tourFrameGeometry(frame)],
          { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" }));
      }
      await Promise.all(animations.map(animation => animation.finished.catch(() => {})));
      if (state.tour !== tour) return;
    }
    positionTour();
    panel.focus({ preventScroll: true });
  } catch {
    if (state.tour === tour) {
      finishTour();
      showToast(language ? "Could not open the guide. Try again." : "Không mở được hướng dẫn. Bạn có thể thử lại.");
    }
  } finally {
    exitAnimation?.cancel();
    if (state.tour === tour) {
      tour.busy = false;
      overlay.setAttribute("aria-busy", "false");
      positionTour();
    }
  }
}

function finishTour() {
  const tour = state.tour;
  if (!tour) return;
  state.tour = null;
  for (const element of [$(".tour-panel"), $(".tour-frame"), $(".tour-halo")]) {
    element.getAnimations().forEach(animation => animation.cancel());
  }
  els.guideModal.setAttribute("aria-busy", "false");
  els.guideModal.classList.remove("tour-traveling", "tour-target-offscreen");
  $("#tour-travel-label").hidden = true;
  localStorage.setItem(GUIDE_KEYS[tour.section], "1");
  if (els.guideModal.matches(":popover-open")) els.guideModal.hidePopover();
  tourSetInert(false);
  if (els.detail.open) els.detail.close();
  delete els.detail.dataset.tourPreview;
  els.filtersPanel.hidden = true;
  state.result = tour.originalResult;
  state.search = tour.originalSearch;
  state.chip = tour.originalChip;
  els.searchInput.value = state.search;
  document.querySelectorAll(".chip[data-chip]").forEach(button => button.classList.toggle("active", button.dataset.chip === state.chip));
  state.groupGuideCollapsed = tour.originalCollapsed;
  state.tab = tour.originalTab;
  if (tour.originalLanding) { switchTab("explore", true); showLanding(true); }
  else switchTab(tour.originalTab, false, true);
  if (state.result) renderList();
  requestAnimationFrame(() => {
    window.scrollTo({ top: tour.scrollY, behavior: "instant" });
    if (tour.focus?.isConnected && tour.focus.getClientRects().length) tour.focus.focus({ preventScroll: true });
    else if (tour.originalTab === "account") $(`#acc-guide-${tour.section}`)?.focus({ preventScroll: true });
  });
}

function maybeOpenTabGuide(tab) {
  if (!state.tourReady || state.tour || state.tab !== tab || !GUIDE_KEYS[tab] ||
      !els.viewLanding.hidden || localStorage.getItem(GUIDE_KEYS[tab])) return;
  if (tab === "explore" ? els.viewExplore.hidden : els.viewGroup.hidden) return;
  if (document.querySelector("dialog[open]")) return;
  openGuideModal(tab);
}

async function openGuideModal(section) {
  if (state.tour || !TOUR_STEPS[section]) return;
  const tour = {
    section, steps: TOUR_STEPS[section],
    index: 0, previousIndex: -1, busy: true, originalResult: state.result, originalTab: state.tab,
    originalLanding: !els.viewLanding.hidden, originalCollapsed: state.groupGuideCollapsed,
    scrollY: window.scrollY, focus: document.activeElement, shops: [],
    originalSearch: state.search, originalChip: state.chip
  };
  state.tour = tour;
  state.search = "";
  state.chip = "all";
  els.searchInput.value = "";
  document.querySelectorAll(".chip[data-chip]").forEach(button => button.classList.toggle("active", button.dataset.chip === "all"));
  if (state.result) renderList();
  // Read-only preview results make every step available even with restrictive saved filters.
  try {
    tour.shops = state.result?.restaurants || [];
    if (tour.shops.length < 2) {
      const params = new URLSearchParams({ building: els.building.value || "D9",
        nextClassAt: new Date(Date.now() + 180 * 60000).toISOString(),
        maxDistanceM: 2000, maxPrice: 120000, minRating: 0, maxTotalMinutes: 180 });
      const sample = await api(`/api/restaurants?${params}`);
      if (sample.restaurants.length) {
        tour.shops = sample.restaurants;
        state.result = sample;
        renderList();
      }
    }
    $("#close-guide").onclick = finishTour;
    $("#guide-done-btn").onclick = finishTour;
    $("#guide-prev-btn").onclick = () => showTourStep(tour.index - 1);
    $("#guide-next-btn").onclick = () => showTourStep(tour.index + 1);
    tour.busy = false;
    await showTourStep(0);
  } catch {
    finishTour();
    showToast("Không mở được hướng dẫn. Bạn có thể thử lại.");
  }
}

window.addEventListener("resize", positionTour);
window.addEventListener("scroll", positionTour, true);
document.addEventListener("keydown", event => {
  if (!state.tour || !els.guideModal.matches(":popover-open")) return;
  if (event.key === "Escape") {
    event.preventDefault();
    event.stopPropagation();
    finishTour();
  } else if (event.key === "Tab") {
    const buttons = [...els.guideModal.querySelectorAll("button")].filter(button => !button.hidden && !button.disabled);
    if (!buttons.includes(document.activeElement) || (event.shiftKey && document.activeElement === buttons[0]) ||
        (!event.shiftKey && document.activeElement === buttons.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? buttons.at(-1) : buttons[0]).focus();
    }
  }
}, true);

async function syncGroupRoom() {
  if (state.tour || !state.session.code) return;
  const code = state.session.code;
  try {
    const fresh = await api(`/api/groups/${encodeURIComponent(code)}`);
    if (state.tour || state.session.code !== code) return;
    const prevJson = JSON.stringify(state.session.group || {});
    const nextJson = JSON.stringify(fresh);
    const prevMembers = state.session.group?.members?.length || 0;
    const prevStatus = state.session.group?.status;
    state.session.group = fresh;
    saveJson(SESSION_KEY, state.session);
    if (fresh.votingClosed && fresh.status === "open" && state.session.memberId === fresh.hostId && state.session.remindedDeadline !== fresh.voteDeadline) {
      state.session.remindedDeadline = fresh.voteDeadline;
      saveJson(SESSION_KEY, state.session);
      showToast("Đã hết hạn bình chọn. Hãy chốt quán cho nhóm.");
    }
    if (prevJson !== nextJson || prevMembers !== fresh.members.length || prevStatus !== fresh.status) {
      if (state.tab === "group" && document.activeElement?.id !== "deadline-input") renderGroupPanel();
    }
  } catch (error) {
    if (isUnavailableRoom(error) && state.session.code === code) {
      clearRoomSession(code, error.status === 410 ? "Bữa ăn đã kết thúc. Phòng đã được đóng." : "Phòng không còn tồn tại.");
    }
    // Transient network errors are retried on the next poll.
  }
}

function renderGroupStepper(activeStep, isHost = true) {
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
        ["Bình chọn quán", "Xem danh sách quán và bấm 'Bình chọn' quán bạn thích."],
        isHost
          ? ["Chốt địa điểm", "Xem kết quả realtime và bấm 'Chốt địa điểm' để đi ăn."]
          : ["Chờ chốt quán", "Theo dõi kết quả, trưởng nhóm sẽ chốt quán cho cả nhóm."]
      ];
  return `
    <div class="group-progress">
      <ol class="group-stepper">
        ${steps.map(([title, desc], i) => {
          const num = i + 1;
          const cls = num === activeStep ? "is-active" : num < activeStep ? "is-done" : "";
          return `
            <li class="stepper-item ${cls}" ${num === activeStep ? 'aria-current="step"' : ""}>
              <span class="guide-num">${num < activeStep ? "✓" : num}</span>
              <div><strong>${title}</strong><span class="card-sub">${desc}</span></div>
            </li>`;
        }).join("")}
      </ol>
    </div>
  `;
}

function currentPreferences() {
  const buildingId = effectiveBuildingId();
  return { building: buildingId, returnBuilding: buildingId,
    nextClassAt: new Date(els.nextClass.value).toISOString(), maxPrice: Number(els.price.value),
    maxDistanceM: Number(els.distance.value), minRating: Number(els.rating.value), maxTotalMinutes: Number(els.minutes.value) };
}

function memberCredentials() {
  return { memberId: state.session.memberId, guestToken: state.session.guestToken };
}

function memberSchedule(member) {
  const p = member.preferences;
  if (!p?.nextClassAt) return "";
  const time = new Date(p.nextClassAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
  return ` · ${escapeHtml(p.building)}, vào lớp ${time}`;
}

async function updateGroupPreferences(preferences, message) {
  const code = state.session.code;
  try {
    const updated = await api(`/api/groups/${code}/preferences`, { method: "PATCH", body: JSON.stringify({ ...memberCredentials(), preferences }) });
    if (state.session.code !== code) return;
    state.session.group = updated;
    saveJson(SESSION_KEY, state.session);
    if (state.tab === "group") renderGroupPanel();
    showToast(message);
  } catch (err) { showToast(err.message); }
}

/** Đổi tòa hoặc giờ học thì báo ngay cho phòng đang mở; giữ nguyên bộ lọc đã dùng cho nhóm. */
function shareSchedule() {
  const g = state.session.group;
  if (state.tour || !g || g.status !== "open") return;
  const now = currentPreferences();
  const mine = g.members.find((m) => m.id === state.session.memberId)?.preferences;
  updateGroupPreferences({ ...now, ...mine, building: now.building, returnBuilding: now.returnBuilding, nextClassAt: now.nextClassAt }, "Đã cập nhật giờ học của bạn cho nhóm.");
}

/** Trên điện thoại, khi đã ở trong phòng thì thu gọn khung giờ học, chỉ mở ra khi người dùng muốn đổi. */
function syncScheduleCard() {
  els.contextCard.classList.toggle("in-room", state.tab === "group" && Boolean(state.session.group) && !state.roomSettingsOpen);
}

/** Quán đã chốt: thông tin cả nhóm cần nhất lúc này, nên đặt to ngay đầu phòng. */
function renderWinner(g, shop, isHost) {
  return `
    <div class="winner-card">
      ${shop?.image ? `<img src="${escapeHtml(shop.image)}" alt="${escapeHtml(g.winner.name)}" />` : ""}
      <div class="winner-body">
        <p class="winner-label">Đã chốt: cả nhóm đi ăn ở</p>
        <h2>${escapeHtml(g.winner.name)}</h2>
        <p>${escapeHtml(g.winner.address)}</p>
        ${shop ? `<p>${formatDistance(shop.distanceMeters)} · ${shop.walkMinutes} phút đi bộ · ~${formatPrice(shop.avgPrice)}</p>` : ""}
      </div>
      <div class="winner-actions">
        <a class="btn-primary" href="${escapeHtml(g.winner.mapsUrl)}" target="_blank" rel="noopener"><i data-lucide="map-pin" class="icon-sm"></i> Chỉ đường</a>
        ${isHost ? `<button type="button" class="btn-secondary" id="finish-meal-btn"><i data-lucide="rotate-ccw" class="icon-sm"></i> Ăn xong · Mở bình chọn mới</button>` : ""}
      </div>
    </div>`;
}

async function renderGroupPanel(preview = null) {
  if (state.tour && !preview) return;
  const session = preview || state.session;
  if (!preview && state.session.group && !state.result && !state.resultTried) {
    // Phòng chưa ai khai báo điều kiện thì bình chọn theo kết quả tìm quán; tải nếu chưa có (thử 1 lần).
    state.resultTried = true;
    refresh()
      .catch(() => {})
      .finally(() => { if (!state.tour && state.tab === "group") renderGroupPanel(); });
  }
  if (session.group) {
    const g = session.group;
    const isHost = g.hostId === session.memberId;
    const inviteUrl = `${location.origin}/?join=${g.code}`;
    const hasGroupPrefs = Boolean(preview) || g.members.some((m) => m.preferences);
    const shops = hasGroupPrefs ? g.recommendations || [] : state.result?.restaurants || [];
    const myVote = g.votes.find((v) => v.memberId === session.memberId);
    const myChoiceIds = new Set(myVote?.restaurantIds || []);
    const SHORT_LIST = 6;
    // Rút gọn danh sách, nhưng luôn giữ quán mình đã chọn để còn rút phiếu được.
    const visibleShops = state.showAllShops ? shops : shops.filter((s, i) => i < SHORT_LIST || myChoiceIds.has(s.id));

    const rawTally = Array.isArray(g.tally)
      ? g.tally
      : Object.entries(g.tally || {}).map(([restaurantId, votes]) => ({ restaurantId, votes }));
    const tallyEntries = rawTally
      .filter((r) => Number(r.votes || 0) > 0);
    const eligibleEntries = tallyEntries.filter((r) => r.eligible !== false);
    const topCount = Number(eligibleEntries[0]?.votes || 0);
    const leaders = eligibleEntries.filter((r) => Number(r.votes) === topCount);
    const isTie = leaders.length > 1 && topCount > 0;
    const votedMemberIds = new Set(g.votes.filter((v) => v.restaurantIds?.length).map((v) => v.memberId));
    const unvotedNames = g.members.filter((m) => !votedMemberIds.has(m.id)).map((m) => m.name);
    const deadlineMs = g.voteDeadline ? Date.parse(g.voteDeadline) : null;
    const expired = Boolean(g.votingClosed || (deadlineMs && deadlineMs <= Date.now()));
    const canVote = g.status === "open" && !expired;
    const needsConfirmAsk = canVote && unvotedNames.length > 0;
    const roomInitial = (String(g.name || "N").trim()[0] || "N").toUpperCase();
    syncScheduleCard();

    // Phòng tự vẽ lại khi có người vote; giữ con trỏ nếu đang gõ ở ô tìm quán.
    const typing = document.activeElement?.id === "room-shop-search"
      ? [document.activeElement.selectionStart, document.activeElement.selectionEnd]
      : null;
    els.groupPanel.innerHTML = `
      ${!preview ? `
        <div class="room-top-bar">
          <button type="button" class="btn-back-bar" id="back-my-groups">
            <i data-lucide="arrow-left" class="icon-sm"></i>
            <span>Nhóm của tôi</span>
          </button>
        </div>
      ` : ""}
      <div class="panel-card room-chat-header">
        <div class="room-chat-top">
          <div class="room-chat-avatar" aria-hidden="true">${escapeHtml(roomInitial)}</div>
          <div class="room-chat-title">
            <div class="room-chat-name-row">
              <h2>${escapeHtml(g.name)}</h2>
              <span class="badge ${g.status === "confirmed" ? "safe" : "best"}">${g.status === "confirmed" ? "Đã chốt" : "Đang bình chọn"}</span>
            </div>
            <p class="card-sub room-chat-sub">Mã ${escapeHtml(g.code)} · ${g.members.length} thành viên</p>
          </div>
        </div>
        <div class="room-action-grid">
          <button type="button" class="room-action-btn" id="toggle-members">
            <i data-lucide="users" class="icon-xs"></i>
            <span>Xem thành viên</span>
          </button>
          <button type="button" class="room-action-btn" id="copy-code">
            <i data-lucide="copy" class="icon-xs"></i>
            <span>Sao chép mã mời</span>
          </button>
          <button type="button" class="room-action-btn is-primary" id="copy-invite">
            <i data-lucide="share-2" class="icon-xs"></i>
            <span>Sao chép link mời</span>
          </button>
          <button type="button" class="room-action-btn is-danger" id="leave-group">
            <i data-lucide="log-out" class="icon-xs"></i>
            <span>Rời phòng</span>
          </button>
        </div>

        <div class="member-chips" hidden>${g.members.map((m) => escapeHtml(m.name)).join(", ")}</div>
        ${g.status === "open" && deadlineMs ? `
          <div class="deadline-box ${expired ? "is-expired" : ""}" id="deadline-box" data-deadline="${deadlineMs}">
            ${deadlineText(deadlineMs, isHost)}
          </div>
        ` : ""}
        ${g.status === "open" ? `<details class="room-settings" ${state.roomSettingsOpen ? "open" : ""}>
          <summary>${isHost ? "Đổi hạn bình chọn, giờ học của tôi" : "Đổi giờ học, bộ lọc của tôi"}</summary>
          <div class="room-tools">
            ${isHost ? `<form id="deadline-form" class="deadline-form"><label class="input-field">Hạn bình chọn<input id="deadline-input" type="datetime-local" required value="${g.voteDeadline ? toLocalInput(new Date(g.voteDeadline)) : ""}"></label><button class="btn-secondary" type="submit">Lưu hạn</button></form>` : ""}
            <div><p class="card-sub">Đổi tòa hoặc giờ vào lớp ở khung trên cùng, danh sách quán của nhóm sẽ tự cập nhật.</p><button id="share-preferences" class="btn-secondary" type="button">Dùng cả bộ lọc giá, khoảng cách của tôi cho nhóm</button></div>
          </div>
        </details>` : ""}
      </div>
      ${g.winner ? renderWinner(g, shops.find((s) => s.id === g.winner.id), isHost) : ""}

      ${g.status === "confirmed" ? "" : `<div class="room-grid">
      <div class="panel-card room-results">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:12px;flex-wrap:wrap">
          <h3 style="margin:0"><span class="live-dot"></span> Kết quả bình chọn</h3>
          ${isHost && g.status === "open" ? `<button type="button" class="btn-primary" id="confirm-group" ${eligibleEntries.length === 0 ? "disabled" : ""}><i data-lucide="check" class="icon-sm"></i> Chốt địa điểm</button>` : ""}
        </div>

        ${isHost && needsConfirmAsk && eligibleEntries.length && state.confirmAsk === g.code ? `
          <div class="confirm-ask" role="alert">
            <p><strong>Còn ${unvotedNames.length} người chưa chọn (${unvotedNames.map(escapeHtml).join(", ")}).</strong> Chốt <strong>${escapeHtml(eligibleEntries[0].name)}</strong> luôn? Chốt rồi không đổi lại được.</p>
            <div><button type="button" class="btn-primary" id="confirm-anyway">Vẫn chốt</button><button type="button" class="btn-secondary" id="confirm-wait">Đợi thêm</button></div>
          </div>` : ""}
        <div class="vote-progress">
          <div class="vote-bar-track"><div class="vote-bar-fill" style="width:${Math.round((votedMemberIds.size / Math.max(1, g.members.length)) * 100)}%"></div></div>
          <p class="card-sub"><strong>${votedMemberIds.size}/${g.members.length} người đã bình chọn</strong>${unvotedNames.length && g.status === "open" ? ` · Chưa chọn: ${unvotedNames.map(escapeHtml).join(", ")}` : ""}</p>
        </div>

        ${isTie && g.status === "open" ? `<div class="live-note-box" style="background:var(--warn-soft);border-color:var(--warn-border);color:var(--warn-text);margin-bottom:10px">Đang hòa phiếu (${topCount} phiếu). Nếu chốt ngay, app chọn quán gần hơn: <strong>${escapeHtml(leaders[0].name)}</strong>.</div>` : ""}
        ${tallyEntries.length && !eligibleEntries.length && g.status === "open" ? `<div class="live-note-box" style="background:var(--warn-soft);border-color:var(--warn-border);color:var(--warn-text);margin-bottom:10px">Các quán đã được chọn không còn hợp với cả nhóm. Hãy bình chọn quán khác${expired ? " (trưởng nhóm cần đổi hạn bình chọn)" : ""}.</div>` : ""}
        ${tallyEntries.length === 0 ? `<p class="card-sub">Chưa có phiếu nào. Chọn quán trong danh sách để bắt đầu.</p>` : `
          <div class="vote-list">
            ${tallyEntries.map((row, idx) => {
              const shopId = row.restaurantId;
              const count = Number(row.votes);
              const shop = shops.find((s) => s.id === shopId);
              const pct = Math.round((count / Math.max(1, g.members.length)) * 100);
              const isWinner = g.winner?.id === shopId;
              const isLeader = isWinner || (!g.winner && idx === 0 && !isTie && row.eligible !== false);
              // Bằng phiếu thì cùng hạng, để không hiểu nhầm là đã phân thắng thua.
              const rank = tallyEntries.findIndex((r) => Number(r.votes) === count && (r.eligible !== false) === (row.eligible !== false)) + 1;
              const voters = g.votes
                .filter((v) => v.restaurantIds?.includes(shopId))
                .map((v) => g.members.find((m) => m.id === v.memberId)?.name)
                .filter(Boolean);
              return `
                <div class="vote-rank-card ${isLeader ? "is-leader" : ""}">
                  <div class="vote-rank-top">
                    <div style="display:flex;align-items:center;gap:10px;min-width:0">
                      <span class="rank-pill ${isLeader ? "rank-1" : ""}">#${rank}</span>
                      ${shop?.image ? `<img src="${escapeHtml(shop.image)}" alt="" style="width:40px;height:40px;border-radius:8px;object-fit:cover;flex-shrink:0" />` : ""}
                      <div style="min-width:0">
                        <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
                          <strong style="font-size:14px">${escapeHtml(shop?.name || row.name || shopId)}</strong>
                          ${isLeader ? `<span class="badge safe">${isWinner ? "Đã chốt" : "Dẫn đầu"}</span>` : ""}
                          ${row.eligible === false && g.status === "open" ? `<span class="badge late">Không còn hợp với cả nhóm</span>` : ""}
                        </div>
                        <div class="card-sub">${voters.length ? `Đã chọn: ${voters.map(escapeHtml).join(", ")}` : ""}</div>
                      </div>
                    </div>
                    <div style="text-align:right;flex-shrink:0">
                      <strong style="font-size:15px;color:var(--primary)">${count}/${g.members.length} người</strong>
                      <div class="card-sub">${pct}% nhóm chọn</div>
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

      ${g.status === "confirmed" ? "" : `<div class="panel-card room-shops">
        <h3>Chọn quán</h3>
        <p class="card-sub">Chọn được nhiều quán, đổi phiếu thoải mái trước khi chốt. Bấm tên quán để xem món.</p>
        <div class="room-search-wrap">
          <i data-lucide="search" class="icon-sm room-search-icon"></i>
          <input id="room-shop-search" class="room-search-input" type="text" value="${escapeHtml(state.roomSearch || "")}" placeholder="Tìm quán, món hoặc đường…" autocomplete="off" />
          <button type="button" id="room-shop-clear" class="room-search-clear" aria-label="Xóa từ khóa" ${state.roomSearch ? "" : "hidden"}>
            <i data-lucide="x" class="icon-xs"></i>
          </button>
        </div>
        <div class="vote-list" id="room-vote-list"></div>
        <div id="room-show-more-wrap"></div>
      </div>`}
      </div>`}
    `;

    function renderRoomShopList() {
      const listEl = $("#room-vote-list");
      const moreEl = $("#room-show-more-wrap");
      if (!listEl) return;
      const query = plainText((state.roomSearch || "").trim());
      const listToShow = query
        ? shops.filter((s) => plainText([s.name, s.category, s.address, ...(s.dishes || [])].join(" ")).includes(query))
        : visibleShops;

      if (!listToShow.length) {
        listEl.innerHTML = `<p class="card-sub">${query
          ? "Không có quán nào khớp mà cả nhóm đều kịp."
          : "Chưa có quán hợp với cả nhóm. Hãy cập nhật giờ vào lớp hoặc nới bộ lọc."}</p>`;
      } else {
        listEl.innerHTML = listToShow.map((s) => {
          const isMine = myChoiceIds.has(s.id);
          return `
            <div class="room-shop-card ${isMine ? "is-selected" : ""}">
              <div class="room-shop-main">
                <img class="room-shop-img" src="${escapeHtml(s.image)}" alt="${escapeHtml(s.name)}" loading="lazy" />
                <div class="room-shop-info">
                  <button type="button" class="room-shop-name" data-room-detail="${s.id}">${escapeHtml(s.name)}</button>
                  <div class="room-shop-meta">
                    <span>${s.walkMinutes}p đi bộ</span>
                    <span>·</span>
                    <span>~${formatPrice(s.avgPrice)}</span>
                    <span>·</span>
                    <span>★ ${s.rating || "–"}</span>
                  </div>
                  ${s.address ? `<p class="room-shop-addr">${escapeHtml(s.address)}</p>` : ""}
                </div>
              </div>
              ${canVote ? `
                <button type="button" class="${isMine ? "btn-secondary" : "btn-vote"} room-vote-btn" data-vote="${s.id}" ${isMine ? 'data-unvote="1"' : ""}>
                  <i data-lucide="${isMine ? "check" : "vote"}" class="icon-sm"></i>
                  <span>${isMine ? "Đã chọn (Bỏ chọn)" : "Bình chọn"}</span>
                </button>
              ` : ""}
            </div>
          `;
        }).join("");
      }

      if (moreEl) {
        moreEl.innerHTML = !query && visibleShops.length < shops.length
          ? `<button type="button" class="btn-outline show-more" id="show-all-shops">Xem thêm ${shops.length - visibleShops.length} quán</button>`
          : "";
        if ($("#show-all-shops")) {
          $("#show-all-shops").onclick = () => { state.showAllShops = true; renderRoomShopList(); };
        }
      }

      listEl.querySelectorAll("[data-room-detail]").forEach((btn) => {
        btn.onclick = () => openDetail(btn.dataset.roomDetail).catch((err) => showToast(err.message));
      });
      listEl.querySelectorAll("[data-vote]").forEach((btn) => {
        btn.onclick = async () => {
          if (btn.disabled) return;
          btn.disabled = true;
          const isUnvote = btn.dataset.unvote === "1";
          const prevGroup = structuredClone(state.session.group);
          try {
            const updated = await api(`/api/groups/${g.code}/votes`, {
              method: "POST",
              body: JSON.stringify({
                ...memberCredentials(),
                restaurantIds: isUnvote ? [...myChoiceIds].filter(id => id !== btn.dataset.vote) : [...myChoiceIds, btn.dataset.vote]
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
      renderIcons();
    }

    renderRoomShopList();
    if ($("#room-shop-search")) {
      const searchInput = $("#room-shop-search");
      const clearBtn = $("#room-shop-clear");
      if (typing) {
        searchInput.focus({ preventScroll: true });
        searchInput.setSelectionRange(...typing);
      }
      searchInput.oninput = (e) => {
        state.roomSearch = e.target.value;
        if (clearBtn) clearBtn.hidden = !state.roomSearch;
        renderRoomShopList();
      };
      if (clearBtn) {
        clearBtn.onclick = () => {
          state.roomSearch = "";
          searchInput.value = "";
          clearBtn.hidden = true;
          renderRoomShopList();
          searchInput.focus();
        };
      }
    }

    syncScheduleCard();
    renderIcons();
    if (preview) return;
    if ($("#toggle-group-guide")) {
      $("#toggle-group-guide").onclick = () => {
        state.groupGuideCollapsed = !state.groupGuideCollapsed;
        renderGroupPanel();
      };
    }
    if ($(".room-settings")) $(".room-settings").ontoggle = (e) => { state.roomSettingsOpen = e.target.open; syncScheduleCard(); };
    $("#toggle-members").onclick = () => {
      els.statusModal.innerHTML = `
        <div class="modal-content">
          <div class="modal-head">
            <div>
              <p class="eyebrow"><i data-lucide="users" class="icon-xs"></i> Phòng ${escapeHtml(g.name)}</p>
              <h3>Thành viên (${g.members.length})</h3>
            </div>
            <button type="button" class="icon-btn" id="close-members-modal"><i data-lucide="x" class="icon-sm"></i></button>
          </div>
          <div class="members-modal-list">
            ${g.members.map((m) => `
              <div class="member-modal-row">
                ${reviewAvatar(m.name)}
                <span class="member-modal-name">${escapeHtml(m.name)}</span>
                ${m.id === g.hostId ? `<span class="badge safe">Chủ phòng</span>` : ""}
              </div>
            `).join("")}
          </div>
        </div>
      `;
      els.statusModal.showModal();
      renderIcons();
      $("#close-members-modal").onclick = () => els.statusModal.close();
    };
    $("#copy-code").onclick = async () => {
      await navigator.clipboard.writeText(g.code);
      showToast(`Đã sao chép mã phòng: ${g.code}`);
    };
    $("#copy-invite").onclick = async () => {
      await navigator.clipboard.writeText(inviteUrl);
      showToast("Đã sao chép link mời bạn bè!");
    };
    if ($("#finish-meal-btn")) {
      $("#finish-meal-btn").onclick = async () => {
        const btn = $("#finish-meal-btn");
        const prevHtml = btn.innerHTML;
        btn.disabled = true;
        btn.textContent = "Đang đặt lại phòng...";
        try {
          const updated = await api(`/api/groups/${g.code}/finish`, {
            method: "POST",
            body: JSON.stringify(memberCredentials())
          });
          state.session.group = updated;
          state.session.remindedDeadline = null;
          saveJson(SESSION_KEY, state.session);
          renderGroupPanel();
          showToast("Đã kết thúc bữa ăn. Phòng sẵn sàng cho lượt bình chọn mới!");
        } catch (err) {
          if (isUnavailableRoom(err)) clearRoomSession(g.code, "Phòng không còn tồn tại.");
          else showToast(err.message);
        } finally {
          if (document.body.contains(btn)) {
            btn.disabled = false;
            btn.innerHTML = prevHtml;
            renderIcons();
          }
        }
      };
    }
    if ($("#back-my-groups")) {
      $("#back-my-groups").onclick = () => {
        state.session = {};
        saveJson(SESSION_KEY, state.session);
        state.groupSubTab = "mine";
        renderGroupPanel();
      };
    }
    $("#leave-group").onclick = async () => {
      if (!isHost && g.status === "open") {
        try {
          await api(`/api/groups/${g.code}/leave`, { method: "POST", body: JSON.stringify(memberCredentials()) });
        } catch (err) { showToast(err.message); return; }
      }
      if (!isHost) forgetMyGroup(g.code);
      state.session = {};
      saveJson(SESSION_KEY, state.session);
      if (state.user) renderGroupPanel(); else switchTab("explore");
      if (isHost && g.status === "open") showToast(`Phòng vẫn mở. Nhập mã ${g.code} để quay lại.`);
    };
    if ($("#deadline-form")) $("#deadline-form").onsubmit = async e => {
      e.preventDefault();
      try {
        state.session.group = await api(`/api/groups/${g.code}/deadline`, { method: "PATCH", body: JSON.stringify({ ...memberCredentials(), voteDeadline: new Date($("#deadline-input").value).toISOString() }) });
        saveJson(SESSION_KEY, state.session);
        renderGroupPanel();
      } catch (err) { showToast(err.message); }
    };
    if ($("#share-preferences")) $("#share-preferences").onclick = () => updateGroupPreferences(currentPreferences(), "Đã áp dụng bộ lọc của bạn cho nhóm.");
    if ($(".room-settings")) $(".room-settings summary").onclick = () => {
      // Khung giờ học nằm trên cùng, trên điện thoại cần cuộn lên mới thấy.
      if (!state.roomSettingsOpen && innerWidth < 768) setTimeout(() => els.contextCard.scrollIntoView({ behavior: "smooth", block: "center" }), 50);
    };
    if ($("#confirm-group")) {
      const confirmGroup = async () => {
        state.confirmAsk = null;
        try {
          const updated = await api(`/api/groups/${g.code}/confirm`, {
            method: "POST",
            body: JSON.stringify(memberCredentials())
          });
          state.session.group = updated;
          saveJson(SESSION_KEY, state.session);
          renderGroupPanel();
          showToast("Đã chốt quán cho nhóm!");
        } catch (err) {
          showToast(err.message);
          renderGroupPanel();
        }
      };
      // Chốt rồi không đổi lại được, nên hỏi lại khi còn người chưa chọn mà vẫn còn thời gian.
      $("#confirm-group").onclick = () => {
        if (!needsConfirmAsk) return confirmGroup();
        state.confirmAsk = g.code;
        renderGroupPanel();
      };
      if ($("#confirm-anyway")) $("#confirm-anyway").onclick = confirmGroup;
      if ($("#confirm-wait")) $("#confirm-wait").onclick = () => { state.confirmAsk = null; renderGroupPanel(); };
    }
    return;
  }

  syncScheduleCard();
  const subTab = !preview && state.groupSubTab === "mine" ? "mine" : "create";
  let myGroups = preview ? [] : loadMyGroups();
  if (!preview) {
    const merged = new Map();
    if (state.user) {
      try {
        const mineRes = await api("/api/groups/mine");
        for (const item of mineRes.groups || []) {
          merged.set(item.code, {
            code: item.code,
            name: item.name,
            status: item.status,
            lunchStart: item.lunchStart,
            lunchEnd: item.lunchEnd,
            memberCount: item.memberCount,
            memberId: item.member?.id || null,
            guestToken: item.member?.guestToken || null
          });
        }
      } catch {}
    }
    // Local guest history and stale saved rooms must also be checked.
    const saved = myGroups.filter(item => !merged.has(item.code));
    await Promise.all(saved.map(async item => {
      try {
        const fresh = await api(`/api/groups/${encodeURIComponent(item.code)}`);
        merged.set(item.code, { ...item, name: fresh.name, status: fresh.status, memberCount: fresh.members.length });
      } catch (error) {
        if (isUnavailableRoom(error)) forgetMyGroup(item.code);
        else merged.set(item.code, item);
      }
    }));
    myGroups = [...merged.values()];
  }

  if (!preview && (state.tour || state.tab !== "group" || state.session.group)) return;
  els.groupPanel.innerHTML = `
    <div class="group-subtabs" role="tablist" aria-label="Chế độ nhóm">
      <button type="button" class="group-subtab ${subTab === "create" ? "active" : ""}" id="tab-group-create">
        <i data-lucide="plus-circle" class="icon-xs"></i> Tạo / Vào phòng
      </button>
      <button type="button" class="group-subtab ${subTab === "mine" ? "active" : ""}" id="tab-group-mine">
        <i data-lucide="folder-heart" class="icon-xs"></i> Nhóm của tôi ${myGroups.length ? `<span class="review-count-badge">${myGroups.length}</span>` : ""}
      </button>
    </div>
    ${subTab === "mine" ? `
      <div class="panel-card">
        <h2>Nhóm của tôi</h2>
        <p class="card-sub">Chọn một phòng bên dưới để vào bình chọn hoặc xem kết quả.</p>
        ${myGroups.length ? `
          <div class="my-groups-list">
            ${myGroups.map((item) => `
              <button type="button" class="my-group-card" data-open-group="${escapeHtml(item.code)}">
                <div class="my-group-top">
                  <strong>${escapeHtml(item.name || `Phòng ${item.code}`)}</strong>
                  <span class="badge ${item.status === "confirmed" ? "safe" : "best"}">${item.status === "confirmed" ? "Đã chốt" : "Đang bình chọn"}</span>
                </div>
                <div class="my-group-meta">
                  <span>Mã ${escapeHtml(item.code)}</span>
                  <span>·</span>
                  ${item.lunchStart && item.lunchEnd ? `<span>${escapeHtml(item.lunchStart)}–${escapeHtml(item.lunchEnd)}</span><span>·</span>` : ""}
                  <span>${item.memberCount || 1} người</span>
                </div>
              </button>
            `).join("")}
          </div>
        ` : `
          <div class="my-groups-empty">
            <p class="card-sub">Bạn chưa tham gia phòng ăn nào.</p>
            <button type="button" class="btn-primary" id="empty-go-create">Tạo phòng đầu tiên</button>
          </div>
        `}
      </div>
    ` : `
    ${renderGroupStepper(1)}
    <div class="create-grid">
    <div class="panel-card">
      <h2>Tạo phòng ăn mới</h2>
      <p class="card-sub">Nhập tên phòng để tạo nhanh và chia sẻ mã cho bạn bè.</p>
      <form id="create-group-form" class="form-stack" style="margin-top:12px">
        <label class="input-field">
          Tên phòng
          <input type="text" id="group-name" placeholder="VD: Team B ăn trưa thứ 4" required />
        </label>
        <button type="submit" class="btn-primary">Tạo phòng mới</button>
      </form>
    </div>
    <div class="panel-card">
      <h3>Join vào phòng mới</h3>
      <p class="card-sub">Nhập mã bạn bè gửi</p>
      <form id="join-code-form" class="search-bar-row" style="margin-top:8px">
        <input type="text" id="join-code-input" placeholder="Nhập mã phòng..." style="flex:1;padding:10px;border-radius:10px;border:1px solid var(--border)" required />
        <button type="submit" class="btn-secondary">Vào phòng</button>
      </form>
    </div>
    </div>
    `}
  `;

  renderIcons();
  if (preview) return;
  $("#tab-group-create").onclick = () => {
    state.groupSubTab = "create";
    renderGroupPanel();
  };
  $("#tab-group-mine").onclick = () => {
    state.groupSubTab = "mine";
    renderGroupPanel();
  };
  if ($("#empty-go-create")) {
    $("#empty-go-create").onclick = () => {
      state.groupSubTab = "create";
      renderGroupPanel();
    };
  }
  els.groupPanel.querySelectorAll("[data-open-group]").forEach((btn) => {
    btn.onclick = async () => {
      const code = btn.dataset.openGroup;
      const saved = myGroups.find((item) => item.code === code);
      try {
        const fresh = await api(`/api/groups/${code}`);
        const matchedMember = state.user ? fresh.members?.find((m) => m.userId === state.user.id) : null;
        const memberId = matchedMember?.id || saved?.memberId || null;
        if (!memberId) {
          await openJoin(code);
          return;
        }
        state.session = { code: fresh.code, memberId, guestToken: saved?.guestToken || null, group: fresh };
        saveJson(SESSION_KEY, state.session);
        rememberMyGroup(fresh, { id: memberId, guestToken: saved?.guestToken || null });
        renderGroupPanel();
      } catch (err) {
        if (isUnavailableRoom(err)) forgetMyGroup(code);
        showToast(err.message);
        renderGroupPanel();
      }
    };
  });
  if (subTab !== "create") return;
  if ($("#toggle-group-guide")) {
    $("#toggle-group-guide").onclick = () => {
      state.groupGuideCollapsed = !state.groupGuideCollapsed;
      renderGroupPanel();
    };
  }
  document.querySelectorAll("[data-deadline-minutes]").forEach((btn) => {
    btn.onclick = () => {
      // Ô datetime-local chỉ có độ chính xác phút nên làm tròn lên để đủ số phút đã chọn.
      const at = Math.ceil((Date.now() + Number(btn.dataset.deadlineMinutes) * 60000) / 60000) * 60000;
      $("#vote-deadline").value = toLocalInput(new Date(at));
    };
  });
  $("#create-group-form").onsubmit = async (e) => {
    e.preventDefault();
    if (!state.user) {
      showToast("Đăng nhập để tạo phòng. Người được mời thì không cần đăng nhập.");
      openAuthModal("login", () => switchTab("group"));
      return;
    }
    try {
      const startDate = new Date();
      const nextClassMs = Date.parse(els.nextClass.value);
      const endDate = new Date(Number.isFinite(nextClassMs) && nextClassMs > startDate.getTime() + 15 * 60000
        ? nextClassMs
        : startDate.getTime() + 90 * 60000);
      const res = await api("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name: $("#group-name").value,
          hostName: state.user?.displayName || "Chủ phòng",
          buildingId: els.building.value || "D9",
          lunchStart: toLocalInput(startDate).slice(11),
          lunchStartAt: startDate.toISOString(),
          lunchEnd: toLocalInput(endDate).slice(11),
          lunchEndAt: endDate.toISOString(),
          voteDeadline: null,
          preferences: currentPreferences()
        })
      });
      state.session = { code: res.code, memberId: res.member.id, guestToken: res.member.guestToken, group: res };
      saveJson(SESSION_KEY, state.session);
      rememberMyGroup(res, res.member);
      state.groupGuideCollapsed = true;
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

function askDisplayName(group) {
  return new Promise((resolve) => {
    els.join.innerHTML = `
      <div class="modal-content">
        <div class="modal-head">
          <div>
            <p class="eyebrow"><i data-lucide="users" class="icon-xs"></i> Lời mời ăn trưa · Mã ${escapeHtml(group.code)}</p>
            <h3>${escapeHtml(group.name)}</h3>
            <p class="card-sub">${group.lunchStart && group.lunchEnd ? `Khung giờ ăn ${escapeHtml(group.lunchStart)}–${escapeHtml(group.lunchEnd)} · ` : ""}${group.members.length} người đã vào phòng</p>
          </div>
          <button type="button" class="icon-btn" id="close-join"><i data-lucide="x" class="icon-sm"></i></button>
        </div>
        <form id="invite-form" class="form-stack">
          <label class="input-field">
            Tên hiển thị của bạn
            <input type="text" id="invite-name" minlength="2" maxlength="40" placeholder="VD: Minh K68" required autofocus />
          </label>
          <div class="form-grid">
            <label class="input-field">Bạn đang ở tòa<select id="invite-building">${els.building.innerHTML}</select></label>
            <label class="input-field">Giờ vào lớp của bạn<input type="datetime-local" id="invite-class" min="${toLocalInput(new Date())}" required /></label>
          </div>
          <p class="card-sub" style="margin:0">App dùng tòa và giờ học của bạn để chỉ gợi ý quán mà cả nhóm đều kịp. Không cần cài app hay tạo tài khoản, nhập tên là vào bình chọn được ngay.</p>
          <button type="submit" class="btn-primary btn-lg">Vào phòng bình chọn</button>
        </form>
      </div>
    `;
    // Máy chưa từng khai báo lịch học thì gợi ý theo phòng, tránh dùng nhầm giờ mặc định làm giới hạn cả nhóm.
    const hasOwnSchedule = Boolean(loadJson(CLASS_KEY)?.nextClassAt);
    $("#invite-building").value = hasOwnSchedule ? els.building.value : group.buildingId;
    $("#invite-class").value = !hasOwnSchedule && Date.parse(group.lunchEndAt) > Date.now()
      ? toLocalInput(new Date(group.lunchEndAt))
      : els.nextClass.value;
    els.join.showModal();
    renderIcons();
    let done = false;
    const finish = (value) => {
      if (done) return;
      done = true;
      els.join.close();
      resolve(value);
    };
    $("#close-join").onclick = () => finish(null);
    els.join.onclose = () => finish(null);
    $("#invite-form").onsubmit = (e) => {
      e.preventDefault();
      const name = $("#invite-name").value.trim();
      if (name.length < 2) return;
      els.building.value = $("#invite-building").value;
      els.nextClass.value = $("#invite-class").value;
      renderClassSlots();
      savePreferences();
      refresh().catch(() => {});
      finish(name);
    };
  });
}

async function openJoin(code) {
  try {
    const group = await api(`/api/groups/${encodeURIComponent(code)}`);
    const guestToken = state.session.code === group.code ? state.session.guestToken : undefined;
    const rejoinId = guestToken ? state.session.memberId : undefined;
    const rejoinMember = rejoinId ? group.members.find((m) => m.id === rejoinId) : null;
    const displayName = state.user?.displayName || rejoinMember?.name || await askDisplayName(group);
    if (!displayName) return;
    const res = await api(`/api/groups/${encodeURIComponent(code)}/join`, {
      method: "POST",
      body: JSON.stringify({ displayName, preferences: currentPreferences(), guestToken })
    });
    state.session = { code: res.code, memberId: res.member.id, guestToken: res.member.guestToken, group: res };
    saveJson(SESSION_KEY, state.session);
    rememberMyGroup(res, res.member);
    history.replaceState(null, "", location.pathname);
    switchTab("group");
    showToast(`Đã vào phòng "${res.name}"`);
  } catch (err) {
    if (isUnavailableRoom(err)) clearRoomSession(code);
    showToast(err.status === 404 ? "Link mời không hợp lệ hoặc phòng không còn tồn tại." : err.message);
  }
}

async function loadGroup(code) {
  try {
    const group = await api(`/api/groups/${encodeURIComponent(code)}`);
    if (state.session.code === code) state.session.group = group;
  } catch (error) {
    if (isUnavailableRoom(error)) clearRoomSession(code, error.message);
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
  saveJson(CLASS_KEY, { building: effectiveBuildingId(), nextClassAt: els.nextClass.value });
}

/** Các giờ vào lớp còn lại trong hôm nay; nếu đã hết tiết hôm nay thì lấy các tiết ngày mai. */
function upcomingClasses(now, minGap) {
  const today = PERIODS.map((p) => {
    const [h, m] = p.split(":").map(Number);
    return new Date(now.getFullYear(), now.getMonth(), now.getDate(), h, m);
  }).filter((d) => d.getTime() - now.getTime() > minGap * 60000);
  if (today.length) return today;
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
  return PERIODS.map((p) => {
    const [h, m] = p.split(":").map(Number);
    return new Date(tomorrow.getFullYear(), tomorrow.getMonth(), tomorrow.getDate(), h, m);
  });
}

/** Danh sách "Vào lớp lúc": chỉ hiển thị các tiết học (bỏ chọn ngày giờ thủ công). */
function renderClassSlots() {
  const slots = upcomingClasses(new Date(), 10).map((d) => toLocalInput(d));
  if (!slots.includes(els.nextClass.value) && slots.length) {
    els.nextClass.value = slots[0];
  }
  els.classSlot.innerHTML = slots.map((v) => `<option value="${v}">Tiết ${PERIODS.indexOf(v.slice(11, 16)) + 1} · ${v.slice(11, 16)}</option>`).join("");
  if (slots.length) els.classSlot.value = els.nextClass.value;
}

function suggestClass(now) {
  const next = upcomingClasses(now, 35)[0];
  if (next) return next;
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
  // Đóng rồi mở lại để thông báo luôn nằm trên hộp thoại vừa mở.
  if (els.toast.showPopover) {
    if (els.toast.matches(":popover-open")) els.toast.hidePopover();
    els.toast.showPopover();
  }
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => {
    if (els.toast.showPopover && els.toast.matches(":popover-open")) els.toast.hidePopover();
    els.toast.hidden = true;
  }, 3000);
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
    err.status = res.status;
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

/** Đồng hồ trên khung iPhone: giờ hiện tại của máy, nhảy đúng lúc sang phút mới. */
function updateFrameClock() {
  const clock = $(".iphone-time");
  if (!clock) return;
  const now = new Date();
  clock.textContent = `${now.getHours()}:${String(now.getMinutes()).padStart(2, "0")}`;
  setTimeout(updateFrameClock, 60000 - (now.getTime() % 60000) + 50);
}
updateFrameClock();
