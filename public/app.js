const PERIODS = ["06:45", "07:35", "08:30", "09:20", "10:15", "11:05", "12:30", "13:20", "14:15", "15:05", "16:00", "16:50"];
const FILTER_KEY = "team-b-filters";
const CLASS_KEY = "team-b-class";
const SESSION_KEY = "team-b-session";
const THEME_KEY = "team-b-theme";
const LANG_KEY = "team-b-lang";
const GUIDE_KEY = "team-b-tour-v2-seen";
const PRESENT_KEY = "team-b-present";

// Chế độ trình chiếu: bật bằng nút trên thanh trên cùng hoặc link ?present=1 (tắt: ?present=0).
(() => {
  const q = new URLSearchParams(location.search).get("present");
  if (q === "1" || q === "0") localStorage.setItem(PRESENT_KEY, q);
  document.documentElement.classList.toggle("present-mode", localStorage.getItem(PRESENT_KEY) === "1");
})();

function isPresentMode() {
  return document.documentElement.classList.contains("present-mode");
}

function togglePresentMode() {
  const on = !isPresentMode();
  document.documentElement.classList.toggle("present-mode", on);
  localStorage.setItem(PRESENT_KEY, on ? "1" : "0");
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
  returnBuilding: $("#return-building"),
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
  stream: null,
  tour: null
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
    els.returnBuilding.innerHTML = '<option value="">Cùng tòa hiện tại</option>' + els.building.innerHTML;
    if (savedClass?.building) els.building.value = savedClass.building;
    if (savedClass?.returnBuilding) els.returnBuilding.value = savedClass.returnBuilding;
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
  const resetToken = new URLSearchParams(location.search).get("reset");
  if (resetToken) {
    history.replaceState(null, "", location.pathname);
    openResetPasswordModal(resetToken);
  } else if (!localStorage.getItem(GUIDE_KEY)) {
    openGuideModal();
  }

  setInterval(() => {
    try { updateCountdown(); } catch {}
    tickVoteDeadline();
  }, 1000);
  setInterval(() => {
    if (state.tour) return;
    if (state.tab === "explore" && !document.hidden) refresh();
    if (state.tab === "group" && state.session.code && !document.hidden) syncGroupRoom();
  }, 2500);
  window.addEventListener("online", () => {
    if (!state.tour && state.tab === "group" && state.session.code) syncGroupRoom();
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
  $("#help-btn").onclick = () => openGuideModal();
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
        switchTab("group");
        await openJoin(joinCode);
      } else {
        switchTab("explore");
      }
      showToast(`Xin chào ${state.user.displayName}!`);
      if (!localStorage.getItem(GUIDE_KEY)) openGuideModal();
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

  [els.building, els.returnBuilding, els.nextClass, els.distance, els.price, els.rating, els.minutes, els.sort].forEach((el) => {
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

function switchTab(tab, tourPreview = false) {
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
  $("#nav-explore-mobile").classList.toggle("active", tab === "explore");
  $("#nav-group-mobile").classList.toggle("active", tab === "group");
  $("#nav-account-mobile").classList.toggle("active", tab === "account");

  if (tab === "explore" && !state.result) refresh().catch(() => {});
  if (tab === "group" && !tourPreview) {
    if (state.session.code) syncGroupRoom();
    state.groupGuideCollapsed = isPresentMode();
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
    returnBuilding: els.returnBuilding.value || els.building.value,
    nextClassAt: new Date(els.nextClass.value).toISOString(),
    maxDistanceM: els.distance.value,
    maxPrice: els.price.value,
    minRating: els.rating.value,
    maxTotalMinutes: els.minutes.value,
    sort: els.sort.value
  });
  const result = await api(`/api/restaurants?${params}`);
  if (state.tour) return;
  state.result = result;
  updateCountdown();
  renderList();
}

function updateCountdown() {
  if (!state.result) return;
  const safe = state.result.safe;
  const target = new Date(safe.nextClassAt).getTime();
  const diffSec = Math.max(0, Math.floor((target - Date.now()) / 1000));
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  const clock = h > 0 ? `${h}h${String(m).padStart(2, "0")}p` : `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  if (els.countdown) els.countdown.textContent = clock;
  const safeMinutes = Math.max(0, Math.floor(diffSec / 60) - safe.bufferMinutes);
  els.bannerCopy.innerHTML = diffSec > 0
    ? `Còn <strong class="countdown-strong">${clock}</strong> đến giờ vào lớp tại ${escapeHtml(state.result.building.name)} · <strong>${safeMinutes} phút</strong> ăn an toàn (đã trừ ${safe.bufferMinutes}p dự phòng).`
    : `Đã đến giờ vào lớp tại ${escapeHtml(state.result.building.name)}. Bấm "Gợi ý tiết" để chọn khoảng nghỉ tiếp theo.`;
}

function openLightbox(src, alt = "") {
  els.lightboxImg.src = src;
  els.lightboxImg.alt = alt;
  els.lightbox.showModal();
}

function crowdInfo(crowd) {
  if (!crowd) {
    return { cls: "unknown", text: "Chưa rõ độ đông", hint: "Chưa có dữ liệu tin cậy về độ đông hiện tại" };
  }
  if (crowd.isLive) {
    return {
      cls: crowdBadgeClass(crowd.level),
      text: `Live · ${crowd.level} (~${crowd.waitMinutes}p)${crowd.updatedAt ? ` · ${timeAgo(crowd.updatedAt)}` : ""}`,
      hint: `Sinh viên ${crowd.updatedBy || ""} báo ${timeAgo(crowd.updatedAt)}`
    };
  }
  if (crowd.reliable) {
    return {
      cls: crowdBadgeClass(crowd.level),
      text: `Theo khung giờ · ${crowd.level} (~${crowd.waitMinutes}p)`,
      hint: `Nguồn: ${crowd.source} · cập nhật ${formatDate(crowd.updatedAt)}`
    };
  }
  return {
    cls: crowdBadgeClass(crowd.level),
    text: `Ước tính · ${crowd.level} (~${crowd.waitMinutes}p)`,
    hint: crowd.basis || "Ước tính theo khung giờ trưa"
  };
}

// Thẻ quán đã có dòng "về lớp còn dư X phút" nên bỏ lý do trùng ý.
function cardReasons(shop) {
  return (shop.reasons || []).filter((r) => !r.startsWith("Dư "));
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

function renderList() {
  if (!state.result) return;
  let shops = [...state.result.restaurants];

  if (state.search) {
    shops = shops.filter((s) =>
      `${s.name} ${s.category} ${s.address}`.toLowerCase().includes(state.search)
    );
  }
  if (state.chip === "fits") shops = shops.filter((s) => s.fits);
  if (state.chip === "quiet") shops = shops.filter((s) => s.crowd?.reliable && (s.crowd.level === "Vắng" || s.crowd.level === "Ít"));
  if (state.chip === "cheap") shops = shops.filter((s) => s.avgPrice <= 35000);
  if (state.chip === "near") shops.sort((a, b) => a.distanceMeters - b.distanceMeters);

  const hiddenLate = state.result.excludedByTime || 0;
  els.listMeta.innerHTML = `<strong>${shops.length} quán kịp giờ</strong>${hiddenLate ? ` · <span class="meta-hidden">đã ẩn ${hiddenLate} quán không kịp quay lại lớp</span>` : ""}<span class="meta-hint"> · "Gợi ý tốt nhất" = 3 quán hợp bộ lọc cá nhân của bạn nhất (gần, nhanh, vừa giá, đánh giá tốt)</span>`;
  if (!shops.length) {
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

  els.list.innerHTML = shops.map((shop) => {
    const crowd = shop.crowd;
    const ci = crowdInfo(crowd);

    return `
      <article class="card ${shop.best ? "is-best" : ""}">
        <div class="card-media">
          <img src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" loading="lazy" />
          <div class="card-badges">
            ${shop.best ? `<span class="badge best"><i data-lucide="sparkles" class="icon-xs"></i> Gợi ý tốt nhất</span>` : ""}
            <span class="badge ${ci.cls}" title="${escapeHtml(ci.hint)}">${escapeHtml(ci.text)}</span>
          </div>
        </div>
        <div class="card-body">
          <div class="card-title-row">
            <h3 class="card-title">${escapeHtml(shop.name)}</h3>
            <span class="card-rating"><i data-lucide="star" class="icon-xs"></i> ${shop.rating || "–"} (${shop.reviewCount} đánh giá)</span>
          </div>
          <div class="card-verdict ${shop.fits ? shop.safety : "late"}">
            <i data-lucide="${shop.safety === "safe" ? "circle-check" : "alarm-clock"}" class="icon-sm"></i>
            <span><strong>${shop.fits ? (shop.safety === "safe" ? "Kịp giờ" : "Sát giờ") : "Có thể trễ"}</strong> · về lớp còn dư <strong>${shop.spareMinutes} phút</strong>${shop.quickestDish ? `<span class="verdict-dish">nếu gọi ${escapeHtml(shop.quickestDish)}</span>` : ""}</span>
          </div>
          <p class="card-sub card-address"><i data-lucide="map-pin" class="icon-xs"></i> ${escapeHtml(shop.category)} · ${escapeHtml(shop.address)}</p>
          ${cardReasons(shop).length ? `<p class="reason-row"><i data-lucide="lightbulb" class="icon-xs"></i> <span><strong>Vì sao gợi ý:</strong> ${cardReasons(shop).map(escapeHtml).join(" · ")}</span></p>` : ""}
          <div class="card-stats">
            <span class="stat-pill"><i data-lucide="navigation" class="icon-xs"></i> ${shop.distanceMeters}m (${shop.walkMinutes}p)</span>
            <span class="stat-pill"><i data-lucide="wallet" class="icon-xs"></i> ~${formatPrice(shop.avgPrice)}</span>
            <span class="stat-pill" title="${escapeHtml(timeBreakdown(shop))}"><i data-lucide="timer" class="icon-xs"></i> Tổng ${shop.totalMinutes}p</span>
          </div>
          <p class="card-sub time-breakdown">${escapeHtml(timeBreakdown(shop))}</p>
          ${!crowd ? `<button type="button" class="text-link" data-speed-reviews="${shop.id}">Xem nhận xét về tốc độ phục vụ</button>` : ""}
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
  els.list.querySelectorAll("[data-speed-reviews]").forEach(btn => {
    btn.onclick = () => openDetail(btn.dataset.speedReviews, true);
  });
  els.list.querySelectorAll("[data-status]").forEach((btn) => {
    btn.onclick = () => openStatusModal(btn.dataset.status);
  });
}

/**
 * Thực đơn gắn với thời gian: với mỗi món chính tính tổng thời gian
 * (đi + chờ lượt + lên món + ăn + về) và so với số phút ăn an toàn còn lại.
 */
function renderMenu(shop, safeMinutes) {
  const walk = shop.walkMinutes + shop.returnWalkMinutes;
  const wait = shop.waitEstimateMinutes || 0;
  const rows = shop.menu.map((m) => {
    const timed = Number.isFinite(m.prepMinutes) && Number.isFinite(m.eatMinutes);
    const isMain = (m.kind || "main") === "main";
    const total = timed ? walk + wait + m.prepMinutes + m.eatMinutes : null;
    const spare = total === null ? null : safeMinutes - total;
    const status = !isMain || spare === null ? null : spare >= 12 ? "safe" : spare >= 0 ? "tight" : "late";
    return { m, timed, isMain, total, spare, status };
  });
  const mains = rows.filter((r) => r.isMain && r.timed);
  const fitting = mains.filter((r) => r.spare >= 0);
  const fastest = fitting.length ? fitting.reduce((a, b) => (a.total <= b.total ? a : b)) : null;
  const cheapest = fitting.length ? fitting.reduce((a, b) => (a.m.price <= b.m.price ? a : b)) : null;

  const summary = mains.length
    ? fitting.length
      ? `Bạn còn <strong>${safeMinutes} phút</strong> an toàn: <strong>${fitting.length}/${mains.length} món</strong> kịp giờ. Nhanh nhất: <strong>${escapeHtml(fastest.m.name)}</strong> (dư ${fastest.spare}p).`
      : `Bạn còn <strong>${safeMinutes} phút</strong> an toàn: <strong>không món nào kịp</strong> nếu ngồi ăn ở đây. Hãy chọn quán khác hoặc món mang đi ở quán gần hơn.`
    : "";

  const statusText = { safe: "Kịp giờ", tight: "Sát giờ", late: "Không kịp" };
  return `
    ${summary ? `<p class="menu-summary ${fitting.length ? "" : "is-late"}"><i data-lucide="utensils" class="icon-xs"></i> <span>${summary}</span></p>` : ""}
    <div class="menu-list">
      ${rows.map(({ m, timed, isMain, total, spare, status }) => `
        <div class="menu-item ${status === "late" ? "is-late" : ""}">
          <div class="menu-item-main">
            <button type="button" class="menu-thumb" data-zoom="${escapeHtml(m.image)}" data-alt="${escapeHtml(m.name)}" aria-label="Phóng to ảnh ${escapeHtml(m.name)}">
              <img src="${escapeHtml(m.image)}" alt="${escapeHtml(m.name)}" />
            </button>
            <div style="min-width:0">
              <span class="menu-name">${escapeHtml(m.name)}</span>
              <span class="menu-tags">
                ${status ? `<span class="badge ${status} small">${statusText[status]}${spare >= 0 ? ` · dư ${spare}p` : ` · thiếu ${-spare}p`}</span>` : ""}
                ${!isMain ? `<span class="badge small">${m.kind === "drink" ? "Đồ uống" : "Gọi kèm"}</span>` : ""}
                ${fastest && fastest.m.id === m.id ? `<span class="badge best small">Nhanh nhất</span>` : ""}
                ${cheapest && cheapest.m.id === m.id && fitting.length > 1 ? `<span class="badge best small">Rẻ nhất kịp giờ</span>` : ""}
                ${m.takeaway ? `<span class="badge small"><i data-lucide="shopping-bag" class="icon-xs"></i> Mang đi được</span>` : ""}
              </span>
              ${timed && isMain ? `<span class="card-sub menu-time"><i data-lucide="timer" class="icon-xs"></i> Lên món ~${m.prepMinutes}p · Ăn ~${m.eatMinutes}p · Tổng cả đi về ~${total}p</span>` : ""}
              ${m.description ? `<span class="card-sub menu-desc">${escapeHtml(m.description)}</span>` : ""}
            </div>
          </div>
          <strong class="menu-price">${formatPrice(m.price)}</strong>
        </div>
      `).join("")}
    </div>
    ${mains.some((r) => r.timed) ? `<p class="source-note">Thời gian lên món/ăn là ước lượng theo loại món, đã cộng ${shop.walkMinutes}p đi + ${shop.returnWalkMinutes}p về + ~${wait}p chờ lượt.</p>` : ""}
  `;
}

function renderReviews(reviews, showAll = false) {
  const list = showAll ? reviews : reviews.slice(0, 8);
  if (!list.length) return `<p class="card-sub">Chưa có đánh giá nào. Hãy là người đầu tiên!</p>`;
  return list.map(renderReview).join("");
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

function formatDate(value) {
  return new Date(value).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

function renderReview(r) {
  return `<div class="review-item" style="flex-direction:column;align-items:flex-start;gap:4px">
    <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:8px;flex-wrap:wrap">
      <strong>${escapeHtml(r.author)}</strong>
      <span class="card-sub">★ ${r.stars} · Tốc độ ${r.speed}/5 · Vệ sinh ${r.hygiene}/5</span>
    </div>
    <time class="card-sub" datetime="${escapeHtml(r.createdAt)}">${escapeHtml(formatDate(r.createdAt))} (${timeAgo(r.createdAt)})</time>
    <span class="card-sub">${escapeHtml(r.text)}</span>
    ${r.photo ? `<button type="button" class="photo-button" data-zoom="${escapeHtml(r.photo)}" data-alt="Ảnh đánh giá"><img src="${escapeHtml(r.photo)}" alt="Ảnh đánh giá" loading="lazy" /></button>` : ""}
  </div>`;
}

function bindZoom() {
  els.detail.querySelectorAll("[data-zoom]").forEach((button) => {
    button.onclick = () => openLightbox(button.dataset.zoom, button.dataset.alt);
  });
}

async function reviewPhoto(file) {
  if (!file) return null;
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) throw new Error("Chọn ảnh JPEG, PNG hoặc WebP.");
  if (file.size > 250000) throw new Error("Ảnh tối đa 250 KB.");
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Không đọc được ảnh."));
    reader.readAsDataURL(file);
  });
}

async function openDetail(id, showSpeedReviews = false, preview = false) {
  const params = new URLSearchParams({
    building: els.building.value || "D9",
    returnBuilding: els.returnBuilding.value || els.building.value,
    nextClassAt: new Date(els.nextClass.value).toISOString()
  });
  const data = await api(`/api/restaurants/${id}?${params}`);
  const shop = data.restaurant;
  const ci = crowdInfo(shop.crowd);
  const speedReviews = shop.reviews.filter((r) => /nhanh|chậm|chờ|lâu|lên món|bê món|ra món/i.test(r.text));

  els.detail.innerHTML = `
    <div class="modal-content">
      <div class="modal-head">
        <div>
          <p class="eyebrow">${escapeHtml(shop.category)}</p>
          <h3>${escapeHtml(shop.name)}</h3>
          <p class="card-sub">${escapeHtml(shop.address)}</p>
          <p class="card-sub" style="margin-top:4px">
            <i data-lucide="star" class="icon-xs"></i> <strong>${shop.rating || "–"}</strong>/5 từ ${shop.reviewCount} đánh giá
            ${shop.speed ? ` · Tốc độ ${shop.speed}/5 · Vệ sinh ${shop.hygiene}/5` : ""}
          </p>
        </div>
        <button type="button" class="icon-btn" id="close-detail"><i data-lucide="x" class="icon-sm"></i></button>
      </div>
      ${shop.sourceNote ? `<p class="source-note"><i data-lucide="info" class="icon-xs"></i> ${escapeHtml(shop.sourceNote)}</p>` : ""}
      <button type="button" class="detail-cover" id="detail-cover" aria-label="Phóng to ảnh quán">
        <img src="${escapeHtml(shop.image)}" alt="${escapeHtml(shop.name)}" />
      </button>

      <div class="time-summary ${shop.fits ? shop.safety : "late"}">
        <div>
          <p class="eyebrow" style="margin:0"><i data-lucide="clock" class="icon-xs"></i> Có kịp giờ vào lớp không?</p>
          <strong class="time-summary-main">${shop.fits ? `Kịp · về lớp còn dư ${shop.spareMinutes} phút` : `Không kịp · cần ${shop.totalMinutes} phút, bạn chỉ còn ${data.safe.safeMinutes} phút an toàn`}</strong>
          <p class="card-sub" style="margin:2px 0 0">${shop.quickestDish ? `Nếu gọi <strong>${escapeHtml(shop.quickestDish)}</strong> (món nhanh nhất): ` : ""}${escapeHtml(timeBreakdown(shop))} = ${shop.totalMinutes}p</p>
        </div>
      </div>

      <div class="card-actions" style="margin-bottom:12px">
        <a class="btn-secondary" href="${escapeHtml(shop.mapsUrl)}" target="_blank" rel="noopener" style="text-align:center;text-decoration:none"><i data-lucide="map-pin" class="icon-sm"></i> Chỉ đường</a>
        <button type="button" class="btn-primary" id="detail-report-status"><i data-lucide="activity" class="icon-sm"></i> Báo tình hình</button>
      </div>

      <h4>Độ đông &amp; thời gian chờ</h4>
      <div class="crowd-summary">
        <span class="badge ${ci.cls}">${escapeHtml(ci.text)}</span>
        <span class="card-sub">${shop.crowd
          ? (shop.crowd.reliable ? escapeHtml(ci.hint) : "Ước tính theo khung giờ trưa (đông nhất 11:30–13:00), không phải số liệu trực tiếp.")
          : "Chưa rõ tình trạng hiện tại của quán."}</span>
        ${!shop.crowd?.isLive ? `<button type="button" class="text-link" id="jump-speed-reviews">Xem nhận xét về tốc độ phục vụ (${speedReviews.length})</button>` : ""}
      </div>
      <div class="review-list" style="margin-bottom:14px">
        ${shop.statusUpdates?.length ? shop.statusUpdates.slice(0, 5).map((u) => `
          <div class="review-item" style="flex-direction:column;align-items:flex-start;gap:4px">
            <div style="display:flex;justify-content:space-between;width:100%;align-items:center;gap:8px;flex-wrap:wrap">
              <strong>${escapeHtml(u.userName)}</strong>
              <span class="badge ${crowdBadgeClass(u.crowdLevel)}">${escapeHtml(u.crowdLevel)} · ~${u.waitMinutes}p · ${timeAgo(u.createdAt)}</span>
            </div>
            ${u.note ? `<span class="card-sub">${escapeHtml(u.note)}</span>` : ""}
          </div>
        `).join("") : `<p class="card-sub">Chưa có sinh viên nào báo tình hình trực tiếp gần đây.</p>`}
      </div>

      <h4>Thực đơn: món nào kịp giờ?</h4>
      ${renderMenu(shop, data.safe.safeMinutes)}
      <h4 id="detail-review-count">Đánh giá gần đây (${shop.reviews.length})</h4>
      <div class="review-list" id="detail-reviews">
        ${renderReviews(shop.reviews)}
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
        <label class="input-field">Ảnh đánh giá (tùy chọn, tối đa 250 KB)<input id="rv-photo" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <button type="submit" class="btn-primary" id="rv-submit-btn">Gửi đánh giá</button>
      </form>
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
  bindZoom();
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
          text: $("#rv-text").value.trim(),
          photo: await reviewPhoto($("#rv-photo").files[0])
        })
      });
      if (res.review) {
        shop.reviews.unshift(res.review);
        $("#detail-review-count").textContent = `Đánh giá gần đây (${shop.reviews.length})`;
        $("#detail-reviews").innerHTML = renderReviews(shop.reviews);
          bindZoom();
        renderIcons();
      }
      $("#rv-text").value = "";
      $("#rv-photo").value = "";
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
        if (!localStorage.getItem(GUIDE_KEY)) openGuideModal();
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
      <div class="panel-card">
        <h3>Cài đặt</h3>
        <div class="settings-row"><div><strong>Hướng dẫn thao tác</strong><p class="card-sub">Tìm quán và ăn nhóm</p></div>
          <button type="button" class="btn-secondary" id="acc-guide-btn">Xem lại hướng dẫn</button>
        </div>
      </div>
    `;
    $("#acc-login").onclick = () => openAuthModal("login");
    $("#acc-register").onclick = () => openAuthModal("register");
    $("#acc-guide-btn").onclick = () => openGuideModal();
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
          <span>${isEn ? "Replay guide" : "Xem lại hướng dẫn"}</span>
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

const TOUR_STEPS = [
  { view: "landing", target: "#landing-tab-register", title: ["Tạo tài khoản hoặc đăng nhập", "Create an account or sign in"], description: ["Đăng ký bằng email, tên đăng nhập và mật khẩu để tạo phòng ăn, đăng đánh giá và báo tình hình quán.", "Register with an email, username and password to create rooms, review restaurants and report crowd status."] },
  { view: "landing", target: "#landing-cta-explore", title: ["Tìm quán ngay", "Explore restaurants"], description: ["Bạn có thể xem danh sách quán và bộ lọc mà không cần đăng nhập.", "Browse restaurants and filters without signing in."] },
  { view: "explore", target: ".class-pick", title: ["Khai báo lịch học", "Set your class schedule"], description: ["Chọn tòa đang học, tòa học tiếp theo và giờ vào lớp. Hệ thống tính thời gian đi, chờ món, ăn và quay về lớp.", "Choose your current and next building and class time. The app estimates travel, waiting and eating time."] },
  { view: "explore", target: ".countdown-chip", title: ["Theo dõi thời gian còn lại", "Check time remaining"], description: ["Đồng hồ đếm ngược giúp bạn tránh trễ lớp. Hệ thống còn chừa 8 phút dự phòng.", "The countdown helps you avoid being late, with an 8-minute safety buffer."] },
  { view: "explore", target: "#open-filters", title: ["Lọc quán theo nhu cầu", "Filter restaurants"], description: ["Mở Bộ lọc để tìm quán hợp ngân sách, khoảng cách, số sao và thời gian nghỉ.", "Open Filters to match your budget, distance, rating and break time."] },
  { view: "filters", target: "#price", title: ["Điều chỉnh bộ lọc", "Adjust filters"], description: ["Kéo thanh giá và khoảng cách, chọn đánh giá, tổng thời gian và cách sắp xếp. Kết quả cập nhật theo lựa chọn.", "Set price, distance, rating, total time and sorting. Results update as you change them."] },
  { view: "explore", target: "#list .card .card-verdict", title: ["Xem quán có kịp giờ không", "Check restaurant timing"], description: ["Các thẻ cho biết số phút còn dư và tình trạng đông khách nếu có dữ liệu. Nhãn Gợi ý tốt nhất đánh dấu quán phù hợp tiêu chí của bạn.", "Cards show spare minutes and crowd information when available. Best recommendations match your criteria."] },
  { view: "explore", target: "#list [data-detail]", title: ["Mở chi tiết quán", "Open restaurant details"], description: ["Bấm Chi tiết để xem địa chỉ, chỉ đường và thông tin trước khi quyết định.", "Open Details to see the address, directions and restaurant information."] },
  { view: "detail", target: "#detail .menu-item", title: ["Xem món ăn và giá", "View menu and prices"], description: ["Mỗi món có giá, mô tả, thời gian lên món ước lượng và nhãn Kịp giờ, Sát giờ hoặc Không kịp. Bấm ảnh để phóng to.", "Each dish shows its price, description, estimated preparation time and whether it fits your break. Tap a photo to enlarge it."] },
  { view: "detail", target: "#detail-review-count", title: ["Đọc và gửi đánh giá", "Read and write reviews"], description: ["Xem số lượt, ngày đăng và điểm tốc độ, vệ sinh. Đăng nhập để gửi nhận xét hoặc ảnh của bạn.", "Check review counts, dates, speed and hygiene ratings. Sign in to post your review and a photo."] },
  { view: "explore", target: "#list [data-status]", title: ["Báo tình hình quán", "Report crowd status"], description: ["Khi đang ở quán, bấm Báo tình hình để chia sẻ mức độ đông, số phút chờ và ghi chú thực tế cho các bạn khác.", "At a restaurant, report crowd level, waiting time and a note to help other students."] },
  { view: "explore", target: "group-nav", title: ["Chuyển sang ăn nhóm", "Switch to group lunch"], description: ["Tab Nhóm ăn giúp cả nhóm thống nhất quán. Bạn vẫn có thể quay về tab Tìm quán để tìm riêng.", "Group Lunch helps friends agree on one place. Return to Explore whenever you want to search individually."] },
  { view: "create", target: "#create-group-form button[type=submit]", title: ["Tạo phòng ăn", "Create a lunch room"], description: ["Đăng nhập, nhập tên nhóm, khung giờ ăn và hạn bình chọn nếu cần. Sau đó bấm Tạo phòng mới. Đây là giao diện minh họa.", "Sign in, set a room name, lunch time and optional voting deadline, then create the room. This is a preview."] },
  { view: "create", target: "#join-code-form button", title: ["Tham gia phòng có sẵn", "Join an existing room"], description: ["Nhập mã phòng hoặc mở liên kết mời của bạn bè rồi nhập tên hiển thị.", "Enter a room code or open a friend's invitation link and enter your display name."] },
  { view: "room", target: "#copy-invite", title: ["Mời bạn bè", "Invite friends"], description: ["Trong phòng, sao chép link mời để gửi qua Messenger, Zalo hoặc ứng dụng trò chuyện. Bạn bè có thể tham gia ngay trên web. Phòng hiển thị ở đây là minh họa.", "Copy the invite link and send it in a chat. Friends can join in their browser. This room is a preview."] },
  { view: "room", target: "#share-preferences", title: ["Gợi ý cho cả nhóm", "Group recommendations"], description: ["Mỗi thành viên khai báo lịch học và bộ lọc của mình, rồi bấm Cập nhật điều kiện. Danh sách sẽ tính theo tiêu chí chung của nhóm.", "Each member sets their class schedule and filters, then shares their preferences to find matches for everyone."] },
  { view: "room", target: "#deadline-input", title: ["Đặt hạn bình chọn", "Set a voting deadline"], description: ["Trưởng nhóm có thể chọn giờ kết thúc bình chọn và được nhắc chốt quán khi hết hạn.", "The host may set a voting deadline and receive an in-app reminder to confirm when it ends."] },
  { view: "room", target: "[data-vote]:not([data-unvote])", title: ["Bình chọn quán", "Vote for restaurants"], description: ["Mỗi người có thể chọn nhiều quán phù hợp. Bấm lại quán đã chọn để rút phiếu.", "Everyone can vote for multiple suitable restaurants. Tap a selected restaurant again to withdraw your vote."] },
  { view: "room", target: ".vote-kpi-grid", title: ["Theo dõi kết quả", "Track voting results"], description: ["Xem tổng phiếu, số thành viên đã và chưa bình chọn, cùng danh sách quán dẫn đầu được cập nhật trực tiếp.", "See total votes, who has voted and the live ranking of restaurants."] },
  { view: "room", target: "#confirm-group", title: ["Chốt địa điểm ăn", "Confirm the restaurant"], description: ["Trưởng nhóm bấm Chốt địa điểm để xác nhận quán phù hợp có nhiều phiếu nhất. Cả nhóm sẽ nhận địa điểm và nút chỉ đường.", "The host confirms the suitable restaurant with the most votes. Everyone receives the destination and directions."] },
  { view: "account", target: "#acc-guide-btn", title: ["Xem lại hướng dẫn bất cứ lúc nào", "Replay the guide anytime"], description: ["Vào tab Cá nhân, phần Cài đặt, rồi chọn Xem lại hướng dẫn. Bạn cũng có thể mở từ nút dấu hỏi trên thanh đầu trang.", "Go to Profile, Settings, then Replay guide. You can also use the question-mark button at the top."] }
];

function tourVisibleTarget(selector) {
  if (selector === "group-nav") {
    selector = "#nav-group-desktop, #nav-group-mobile";
  }
  return [...document.querySelectorAll(selector)].find(el => el.getClientRects().length && el.getBoundingClientRect().width > 0);
}

function deadlineText(deadlineMs, isHost) {
  const left = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
  if (left <= 0) {
    return isHost
      ? `<i data-lucide="bell-ring" class="icon-xs"></i> <strong>Đã hết hạn bình chọn.</strong> Bạn là trưởng nhóm, hãy bấm "Chốt địa điểm" để cả nhóm xuất phát.`
      : `<i data-lucide="lock" class="icon-xs"></i> <strong>Đã hết hạn bình chọn.</strong> Đang chờ trưởng nhóm chốt quán.`;
  }
  return `<i data-lucide="timer" class="icon-xs"></i> Còn <strong class="deadline-clock">${clockText(left)}</strong> để bình chọn`;
}

function clockText(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function tickVoteDeadline() {
  const box = document.getElementById("deadline-box");
  if (!box || state.tab !== "group") return;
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
  const target = tourVisibleTarget(tour.steps[tour.index].target);
  const frame = $(".tour-frame");
  const panel = $(".tour-panel");
  const padding = 7;
  const bounds = target?.getBoundingClientRect();
  const rect = bounds ? {
    left: Math.max(4, bounds.left - padding),
    top: Math.max(4, bounds.top - padding),
    right: Math.min(innerWidth - 4, bounds.right + padding),
    bottom: Math.min(innerHeight - 4, bounds.bottom + padding)
  } : null;
  const visible = rect && rect.right > rect.left && rect.bottom > rect.top;
  frame.hidden = !visible;
  if (visible) {
    Object.assign(frame.style, { left: rect.left + "px", top: rect.top + "px",
      width: rect.right - rect.left + "px", height: rect.bottom - rect.top + "px" });
  }
  const width = panel.offsetWidth;
  const height = panel.offsetHeight;
  const margin = 12;
  const gap = 14;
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
  if (els.guideModal.matches(":popover-open")) els.guideModal.hidePopover();
  tourSetInert(false);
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

async function showTourStep(index) {
  const tour = state.tour;
  if (!tour || tour.busy) return;
  tour.busy = true;
  tour.index = index;
  const step = tour.steps[index];
  const language = state.lang === "en" ? 1 : 0;
  try {
    await prepareTourView(step, tour);
    if (state.tour !== tour) return;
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
      const next = index + (index < tour.previousIndex ? -1 : 1);
      tour.busy = false;
      if (next >= 0 && next < tour.steps.length) return showTourStep(next);
      finishTour();
      return;
    }
    tour.previousIndex = index;
    target.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" });
    els.guideModal.showPopover();
    tourSetInert(true);
    positionTour();
    $(".tour-panel").focus({ preventScroll: true });
    requestAnimationFrame(positionTour);
  } catch {
    finishTour();
    showToast(language ? "Could not open the guide. Try again." : "Không mở được hướng dẫn. Bạn có thể thử lại.");
  } finally {
    tour.busy = false;
  }
}

function finishTour() {
  const tour = state.tour;
  if (!tour) return;
  state.tour = null;
  localStorage.setItem(GUIDE_KEY, "1");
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
  else switchTab(tour.originalTab);
  if (state.result) renderList();
  requestAnimationFrame(() => {
    window.scrollTo({ top: tour.scrollY, behavior: "instant" });
    if (tour.focus?.isConnected && tour.focus.getClientRects().length) tour.focus.focus({ preventScroll: true });
    else if (tour.originalTab === "account") $("#acc-guide-btn")?.focus({ preventScroll: true });
  });
}

async function openGuideModal() {
  if (state.tour) return;
  const tour = {
    steps: els.viewLanding.hidden ? TOUR_STEPS.filter(step => step.view !== "landing") : TOUR_STEPS,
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
  try {
    const code = state.session.code;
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
      if (document.activeElement?.id !== "deadline-input") renderGroupPanel();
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

function currentPreferences() {
  return { building: els.building.value, returnBuilding: els.returnBuilding.value || els.building.value,
    nextClassAt: new Date(els.nextClass.value).toISOString(), maxPrice: Number(els.price.value),
    maxDistanceM: Number(els.distance.value), minRating: Number(els.rating.value), maxTotalMinutes: Number(els.minutes.value) };
}

function memberCredentials() {
  return { memberId: state.session.memberId, guestToken: state.session.guestToken };
}

async function renderGroupPanel(preview = null) {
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
    const unvotedNames = g.members.filter((m) => !votedMemberIds.has(m.id)).map((m) => m.name);
    const deadlineMs = g.voteDeadline ? Date.parse(g.voteDeadline) : null;
    const expired = Boolean(g.votingClosed || (deadlineMs && deadlineMs <= Date.now()));
    const canVote = g.status === "open" && !expired;
    const activeStep = g.status === "confirmed" ? 5 : myChoiceIds.size ? 4 : g.members.length > 1 ? 3 : 2;

    els.groupPanel.innerHTML = `
      ${renderGroupStepper(activeStep)}
      <div class="panel-card">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:10px;flex-wrap:wrap">
          <div>
            <p class="eyebrow"><i data-lucide="users" class="icon-xs"></i> Phòng nhóm · Mã ${escapeHtml(g.code)} · ${g.status === "confirmed" ? "Đã chốt" : "Đang bình chọn"}</p>
            <h2 style="margin-top:4px">${escapeHtml(g.name)}</h2>
            <p class="card-sub" style="margin:2px 0 0"><i data-lucide="utensils" class="icon-xs"></i> Khung giờ ăn ${escapeHtml(g.lunchStart || "11:30")}–${escapeHtml(g.lunchEnd || "13:00")} · Xuất phát từ ${escapeHtml(state.buildings.find((b) => b.id === g.buildingId)?.name || g.buildingId || "")}</p>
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
        <p class="card-sub" style="margin-top:8px">${g.members.length} thành viên · ${votedMemberIds.size}/${g.members.length} người đã bình chọn${unvotedNames.length && g.status === "open" ? ` · Chưa chọn: ${unvotedNames.map(escapeHtml).join(", ")}` : ""}</p>
        ${g.status === "open" && deadlineMs ? `
          <div class="deadline-box ${expired ? "is-expired" : ""}" id="deadline-box" data-deadline="${deadlineMs}">
            ${deadlineText(deadlineMs, isHost)}
          </div>
        ` : ""}
        ${g.status === "open" ? `<div class="room-tools">
          ${isHost ? `<form id="deadline-form" class="deadline-form"><label class="input-field">${g.voteDeadline ? "Đổi hạn bình chọn" : "Đặt hạn bình chọn"}<input id="deadline-input" type="datetime-local" required value="${g.voteDeadline ? toLocalInput(new Date(g.voteDeadline)) : ""}"></label><button class="btn-secondary" type="submit">Lưu thời hạn</button></form>` : ""}
          <button id="share-preferences" class="btn-secondary" type="button">Cập nhật điều kiện của tôi cho nhóm</button>
        </div>` : ""}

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
        <h3>Chọn quán ăn (${shops.length} quán kịp giờ)</h3>
        <p class="card-sub" style="margin-top:-4px">${hasGroupPrefs ? "Danh sách chỉ gồm quán kịp giờ và hợp điều kiện của mọi thành viên đã khai báo." : 'Danh sách lấy theo giờ vào lớp và bộ lọc của bạn ở tab "Tìm quán".'} Mỗi người có thể chọn nhiều quán và đổi phiếu trước khi chốt.</p>
        ${!shops.length ? '<p class="card-sub">Chưa có quán phù hợp cho cả nhóm. Hãy thống nhất nới điều kiện hoặc cập nhật thời gian ăn.</p>' : ""}
        <div class="vote-list">
          ${shops.map((s) => {
            const count = tallyMap[s.id] || 0;
            const isMine = myChoiceIds.has(s.id);
            return `
              <div class="vote-item" style="${isMine ? "border-color:var(--primary);background:var(--primary-soft)" : ""}">
                <div style="display:flex;align-items:center;gap:10px;min-width:0">
                  <img src="${escapeHtml(s.image)}" alt="${escapeHtml(s.name)}" style="width:48px;height:48px;border-radius:8px;object-fit:cover;flex-shrink:0" />
                  <div style="min-width:0">
                    <strong>${escapeHtml(s.name)}</strong> ${s.best ? `<span class="badge best small">Gợi ý tốt nhất${hasGroupPrefs ? " · Nhóm" : ""}</span>` : ""}
                    <div class="card-sub">${s.distanceMeters}m · ~${formatPrice(s.avgPrice)} · ★ ${s.rating} · <span class="badge ${s.safety} small">${safetyText(s)}</span> · <strong>${count} phiếu</strong></div>
                    ${hasGroupPrefs
                      ? (s.best ? `<div class="card-sub">${escapeHtml(s.recommendationReason || "")}</div>` : "")
                      : (s.reasons?.length ? `<div class="card-sub">${s.reasons.map(escapeHtml).join(" · ")}</div>` : "")}
                  </div>
                </div>
                ${canVote ? `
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
    if (preview) return;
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
      if (state.user) renderGroupPanel(); else switchTab("explore");
    };
    if ($("#deadline-form")) $("#deadline-form").onsubmit = async e => {
      e.preventDefault();
      try {
        state.session.group = await api(`/api/groups/${g.code}/deadline`, { method: "PATCH", body: JSON.stringify({ ...memberCredentials(), voteDeadline: new Date($("#deadline-input").value).toISOString() }) });
        saveJson(SESSION_KEY, state.session);
        renderGroupPanel();
      } catch (err) { showToast(err.message); }
    };
    if ($("#share-preferences")) $("#share-preferences").onclick = async () => {
      try {
        state.session.group = await api(`/api/groups/${g.code}/preferences`, { method: "PATCH", body: JSON.stringify({ ...memberCredentials(), preferences: currentPreferences() }) });
        saveJson(SESSION_KEY, state.session);
        renderGroupPanel();
      } catch (err) { showToast(err.message); }
    };
    if ($("#confirm-group")) {
      $("#confirm-group").onclick = async () => {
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
        <div class="form-grid">
          <label class="input-field">Bắt đầu ăn<input type="datetime-local" id="lunch-start" value="${toLocalInput(new Date())}" required></label>
          <label class="input-field">Kết thúc ăn<input type="datetime-local" id="lunch-end" value="${toLocalInput(new Date(els.nextClass.value))}" required></label>
        </div>
        <label class="input-field">Hạn bình chọn (tùy chọn)<input type="datetime-local" id="vote-deadline"></label>
        <div class="quick-deadline">
          ${[5, 10, 15].map((m) => `<button type="button" class="chip" data-deadline-minutes="${m}">Sau ${m} phút</button>`).join("")}
        </div>
        <p class="card-sub" style="margin:0">Hết hạn bình chọn, phòng khóa phiếu để trưởng nhóm chốt ngay, tránh bàn mãi không xong.</p>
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
  if (preview) return;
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
      const res = await api("/api/groups", {
        method: "POST",
        body: JSON.stringify({
          name: $("#group-name").value,
          hostName: $("#host-name").value,
          buildingId: els.building.value || "D9",
          lunchStart: $("#lunch-start").value.slice(11),
          lunchStartAt: new Date($("#lunch-start").value).toISOString(),
          lunchEnd: $("#lunch-end").value.slice(11),
          lunchEndAt: new Date($("#lunch-end").value).toISOString(),
          voteDeadline: $("#vote-deadline").value ? new Date($("#vote-deadline").value).toISOString() : null,
          preferences: currentPreferences()
        })
      });
      state.session = { code: res.code, memberId: res.member.id, guestToken: res.member.guestToken, group: res };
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

function askDisplayName(group) {
  return new Promise((resolve) => {
    els.join.innerHTML = `
      <div class="modal-content">
        <div class="modal-head">
          <div>
            <p class="eyebrow"><i data-lucide="users" class="icon-xs"></i> Lời mời ăn trưa · Mã ${escapeHtml(group.code)}</p>
            <h3>${escapeHtml(group.name)}</h3>
            <p class="card-sub">Khung giờ ăn ${escapeHtml(group.lunchStart || "11:30")}–${escapeHtml(group.lunchEnd || "13:00")} · ${group.members.length} người đã vào phòng</p>
          </div>
          <button type="button" class="icon-btn" id="close-join"><i data-lucide="x" class="icon-sm"></i></button>
        </div>
        <form id="invite-form" class="form-stack">
          <label class="input-field">
            Tên hiển thị của bạn
            <input type="text" id="invite-name" minlength="2" maxlength="40" placeholder="VD: Minh K68" required autofocus />
          </label>
          <p class="card-sub" style="margin:0">Không cần cài app hay tạo tài khoản, nhập tên là vào bình chọn được ngay.</p>
          <button type="submit" class="btn-primary btn-lg">Vào phòng bình chọn</button>
        </form>
      </div>
    `;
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
      if (name.length >= 2) finish(name);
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
    history.replaceState(null, "", location.pathname);
    switchTab("group");
    showToast(`Đã vào phòng "${res.name}"`);
  } catch (err) {
    showToast(err.message === "Không tìm thấy" ? "Link mời không hợp lệ hoặc phòng không còn tồn tại." : err.message);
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
  saveJson(CLASS_KEY, { building: els.building.value, returnBuilding: els.returnBuilding.value, nextClassAt: els.nextClass.value });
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
