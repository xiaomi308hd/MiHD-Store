let appData = [];
let activeCard = null;
let visibleSections = [];
let selectedCategoryIndex = 0;
let activeDownloadId = -1;
let downloadPollTimer = null;

const $ = id => document.getElementById(id);
const nav = $("nav");
const content = $("content");
const ambient = $("ambient");
const heroImage = $("heroImage");

const palettes = [
  ["245,158,11", "124,58,237"], ["34,211,238", "59,130,246"],
  ["236,72,153", "124,58,237"], ["16,185,129", "6,182,212"],
  ["249,115,22", "217,70,239"], ["99,102,241", "6,182,212"],
  ["20,184,166", "14,116,144"], ["244,114,182", "147,51,234"],
  ["251,191,36", "79,70,229"]
];

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function setGlow(index) {
  const p = palettes[Math.abs(index) % palettes.length];
  const toDark = (rgb, lift) => rgb.split(",").map(v => Math.round(Number(v) * 0.11 + lift)).join(",");
  ambient.style.setProperty("--glow-a", p[0]);
  ambient.style.setProperty("--glow-b", p[1]);
  document.documentElement.style.setProperty("--accent", `rgb(${p[1]})`);
  document.documentElement.style.setProperty("--bg-a", `rgb(${toDark(p[0], 5)})`);
  document.documentElement.style.setProperty("--bg-b", `rgb(${toDark(p[1], 8)})`);
}

function updateHero(app, category, index) {
  if (!app) return;
  setGlow(index);
  $("heroTitle").textContent = app.name || "Ứng dụng";
  $("heroDescription").textContent =
    app.description || app.detail || `Ứng dụng thuộc danh mục ${category || "MiHD Store"}`;
  $("heroMeta").textContent = category || "Ứng dụng từ MiHD Store";

  const nextImage = app.thumbnail || "";
  if (heroImage && heroImage.getAttribute("src") !== nextImage) {
    heroImage.classList.add("fade-out");
    const assignImage = () => {
      heroImage.onload = () => heroImage.classList.remove("fade-out", "image-missing");
      heroImage.onerror = () => {
        heroImage.classList.remove("fade-out");
        heroImage.classList.add("image-missing");
        heroImage.removeAttribute("src");
      };
      heroImage.src = nextImage;
      if (heroImage.complete && heroImage.naturalWidth > 0) {
        heroImage.classList.remove("fade-out", "image-missing");
      }
    };
    window.requestAnimationFrame(assignImage);
  } else if (heroImage) {
    heroImage.classList.remove("fade-out", "image-missing");
  }
}

function toast(message) {
  const el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.__mihdToastTimer);
  window.__mihdToastTimer = setTimeout(() => el.classList.remove("show"), 2600);
}

function showDownloadOverlay(app) {
  $("downloadName").textContent = app.name || "Ứng dụng";
  $("downloadStatus").textContent = "Đang khởi tạo tải xuống…";
  $("downloadPercent").textContent = "0%";
  $("downloadBar").style.width = "0%";
  $("downloadBytes").textContent = "Đang kết nối máy chủ";
  $("downloadOverlay").classList.remove("hidden");
  $("downloadCancel").focus();
}

function hideDownloadOverlay() {
  $("downloadOverlay").classList.add("hidden");
  if (activeCard && document.contains(activeCard)) activeCard.focus();
}

function formatBytes(bytes) {
  if (!bytes || bytes < 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes, unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit ? 1 : 0)} ${units[unit]}`;
}

function startDownload(app) {
  if (!app || !app.file) {
    toast("Ứng dụng này chưa có liên kết tải APK.");
    return;
  }
  if (!window.MiHD || typeof window.MiHD.startDownload !== "function") {
    toast("Chức năng tải xuống chưa sẵn sàng. Hãy cập nhật APK MiHD Store.");
    return;
  }
  if (activeDownloadId !== -1) {
    toast("Đang có một lượt tải xuống. Vui lòng chờ hoàn tất.");
    return;
  }

  showDownloadOverlay(app);
  try {
    const id = Number(window.MiHD.startDownload(String(app.file)));
    if (!Number.isFinite(id) || id < 0) {
      $("downloadStatus").textContent = "Không thể bắt đầu tải xuống.";
      $("downloadBytes").textContent = "Kiểm tra kết nối mạng hoặc liên kết APK.";
      $("downloadCancel").textContent = "Đóng";
      return;
    }
    activeDownloadId = id;
    $("downloadCancel").textContent = "Hủy tải";
    pollDownload();
    downloadPollTimer = window.setInterval(pollDownload, 500);
  } catch (error) {
    $("downloadStatus").textContent = "Lỗi khi bắt đầu tải.";
    $("downloadBytes").textContent = error.message || String(error);
  }
}

function pollDownload() {
  if (activeDownloadId < 0 || !window.MiHD) return;
  try {
    const raw = window.MiHD.getDownloadStatus(activeDownloadId);
    const state = JSON.parse(raw || "{}");
    const progress = Math.max(0, Math.min(100, Number(state.progress || 0)));
    $("downloadPercent").textContent = state.total > 0 ? `${progress}%` : "…";
    $("downloadBar").style.width = `${progress}%`;

    if (state.total > 0) {
      $("downloadBytes").textContent =
        `${formatBytes(state.downloaded)} / ${formatBytes(state.total)}`;
    } else {
      $("downloadBytes").textContent = formatBytes(state.downloaded || 0);
    }

    if (state.status === "RUNNING" || state.status === "PENDING" || state.status === "PAUSED") {
      $("downloadStatus").textContent =
        state.status === "PAUSED" ? "Tải xuống đang tạm dừng…" : "Đang tải ứng dụng…";
    } else if (state.status === "SUCCESSFUL") {
      $("downloadPercent").textContent = "100%";
      $("downloadBar").style.width = "100%";
      $("downloadStatus").textContent = "Tải hoàn tất · Đang mở trình cài đặt Android…";
      $("downloadBytes").textContent = formatBytes(state.total || state.downloaded);
      clearInterval(downloadPollTimer);
      downloadPollTimer = null;
      const completedId = activeDownloadId;
      if (window.MiHD?.installDownloadedApk) {
        window.MiHD.installDownloadedApk(completedId);
      } else {
        $("downloadStatus").textContent = "Đã tải xong nhưng APK cũ chưa hỗ trợ mở bộ cài đặt. Hãy cập nhật ứng dụng MiHD Store.";
      }
      activeDownloadId = -1;
      window.setTimeout(hideDownloadOverlay, 3500);
    } else if (state.status === "FAILED") {
      clearInterval(downloadPollTimer);
      downloadPollTimer = null;
      activeDownloadId = -1;
      $("downloadStatus").textContent = "Tải ứng dụng thất bại.";
      $("downloadBytes").textContent = `Mã lỗi: ${state.reason ?? "không xác định"}`;
      $("downloadCancel").textContent = "Đóng";
    }
  } catch (error) {
    $("downloadStatus").textContent = "Đang kiểm tra tiến trình tải…";
  }
}

$("downloadCancel").addEventListener("click", () => {
  if (activeDownloadId >= 0 && window.MiHD?.cancelDownload) {
    window.MiHD.cancelDownload(activeDownloadId);
    clearInterval(downloadPollTimer);
    downloadPollTimer = null;
    activeDownloadId = -1;
    $("downloadStatus").textContent = "Đã hủy tải xuống.";
    $("downloadBytes").textContent = "";
    window.setTimeout(hideDownloadOverlay, 500);
  } else {
    hideDownloadOverlay();
  }
});

function selectCategory(index) {
  if (!appData[index]) return;
  nav.classList.remove("show-focus-ring");
  selectedCategoryIndex = index;
  render([appData[index]], [index], false);
  nav.querySelectorAll("button").forEach(button => {
    button.classList.toggle("active", Number(button.dataset.categoryIndex) === index);
  });
  const first = content.querySelector(".app-card");
  if (first) first.focus();
}

function showAllCategories() {
  nav.classList.remove("show-focus-ring");
  selectedCategoryIndex = null;
  render(appData, appData.map((_, index) => index), false);
  nav.querySelectorAll("button").forEach(button => button.classList.remove("active"));
  const first = content.querySelector(".app-card");
  if (first) first.focus();
}

function keepCategoryVisible(button) {
  if (!button || !nav) return;
  window.requestAnimationFrame(() => {
    const dockRect = nav.getBoundingClientRect();
    const itemRect = button.getBoundingClientRect();
    const inset = 10;
    let target = nav.scrollLeft;

    if (itemRect.left < dockRect.left + inset) {
      target -= (dockRect.left + inset - itemRect.left);
    } else if (itemRect.right > dockRect.right - inset) {
      target += (itemRect.right - dockRect.right + inset);
    }

    if (target !== nav.scrollLeft) {
      nav.scrollTo({ left: Math.max(0, target), behavior: "smooth" });
    }
  });
}

function makeNav() {
  nav.innerHTML = "";
  appData.forEach((category, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = category.category || "Danh mục";
    button.dataset.categoryIndex = index;
    button.tabIndex = 0;
    if (index === 0) button.classList.add("active");
    button.addEventListener("focus", () => {
      nav.querySelectorAll("button").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      setGlow(index);
      keepCategoryVisible(button);
    });
    button.addEventListener("click", () => selectCategory(index));
    nav.appendChild(button);
  });
}

function makeCard(app, categoryName, flatIndex, sectionIndex) {
  const card = document.createElement("article");
  card.className = "app-card";
  card.tabIndex = 0;
  card.dataset.index = flatIndex;
  card.dataset.section = sectionIndex;
  card.innerHTML = `
    <div class="thumb"><img src="${safe(app.thumbnail || "")}" alt="${safe(app.name || "")}" loading="lazy"></div>
    <div class="app-info">
      <div class="app-name">${safe(app.name)}</div>
      <div class="app-sub">${safe(categoryName)}</div>
      <div class="app-size">OK · Tải và cài đặt</div>
    </div>`;

  card.addEventListener("focus", () => {
    activeCard = card;
    document.querySelectorAll(".app-card.selected").forEach(item => item.classList.remove("selected"));
    card.classList.add("selected");
    updateHero(app, categoryName, flatIndex);
    nav.querySelectorAll("button").forEach(item => {
      item.classList.toggle("active", Number(item.dataset.categoryIndex) === sectionIndex);
    });
  });

  card.addEventListener("click", () => startDownload(app));
  card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      startDownload(app);
    }
  });
  card.querySelector("img").addEventListener("error", event => {
    event.currentTarget.style.visibility = "hidden";
  });
  return card;
}

function render(data, categoryIndices = data.map((_, index) => index), focusFirst = true) {
  content.innerHTML = "";
  visibleSections = [];
  let flatIndex = 0;

  data.forEach((category, dataIndex) => {
    const categoryIndex = categoryIndices[dataIndex];
    const apps = Array.isArray(category.apps) ? category.apps : [];
    if (!apps.length) return;

    const categoryName = category.category || "Danh mục";
    const section = document.createElement("section");
    section.className = "category";
    section.dataset.categoryIndex = categoryIndex;
    section.innerHTML = `
      <div class="category-head">
        <h2>${safe(categoryName)}</h2>
        <span>${apps.length} ứng dụng</span>
      </div>
      <div class="app-row" role="list"></div>`;

    const row = section.querySelector(".app-row");
    apps.forEach(app => {
      if (!app || !app.name) return;
      row.appendChild(makeCard(app, categoryName, flatIndex++, categoryIndex));
    });

    if (row.children.length) {
      content.appendChild(section);
      visibleSections[categoryIndex] = section;
    }
  });

  if (!content.querySelector(".app-card")) {
    content.innerHTML = '<div class="empty">Không có ứng dụng trong danh mục này.</div>';
    return;
  }
  if (focusFirst) {
    const first = content.querySelector(".app-card");
    window.setTimeout(() => first?.focus(), 40);
  }
}

function searchApps(keyword) {
  const indices = selectedCategoryIndex === null
    ? appData.map((_, index) => index)
    : [selectedCategoryIndex];
  const filtered = indices.map(index => ({
    category: appData[index].category,
    apps: (appData[index].apps || []).filter(app =>
      String(app.name || "").toLocaleLowerCase().includes(keyword)
    )
  }));
  render(filtered, indices, false);
  content.querySelector(".app-card")?.focus();
}

function scrollCardIntoView(card, direction) {
  const row = card.closest(".app-row");
  const rowRect = row.getBoundingClientRect();
  const cardRect = card.getBoundingClientRect();
  if (direction === "left" && cardRect.left < rowRect.left + 8) {
    row.scrollTo({ left: row.scrollLeft - (rowRect.left + 8 - cardRect.left), behavior: "smooth" });
  } else if (direction === "right" && cardRect.right > rowRect.right - 8) {
    row.scrollTo({ left: row.scrollLeft + (cardRect.right - rowRect.right + 8), behavior: "smooth" });
  }
  const sectionRect = card.closest(".category").getBoundingClientRect();
  if (sectionRect.bottom > window.innerHeight - 12) {
    window.scrollTo({ top: window.scrollY + sectionRect.bottom - window.innerHeight + 24, behavior: "smooth" });
  } else if (sectionRect.top < 8) {
    window.scrollTo({ top: window.scrollY + sectionRect.top - 16, behavior: "smooth" });
  }
}

function moveCardFocus(card, direction) {
  const sectionIndex = Number(card.dataset.section || 0);
  const row = card.closest(".app-row");
  const cards = Array.from(row.querySelectorAll(".app-card"));
  const position = cards.indexOf(card);

  if (direction === "left" || direction === "right") {
    const next = cards[position + (direction === "right" ? 1 : -1)];
    if (next) {
      next.focus({ preventScroll: true });
      scrollCardIntoView(next, direction);
      return;
    }
    if (direction === "left") nav.querySelector(`[data-category-index="${sectionIndex}"]`)?.focus();
    return;
  }

  const nextIndex = sectionIndex + (direction === "down" ? 1 : -1);
  const nextSection = visibleSections[nextIndex];
  if (!nextSection) {
    if (direction === "up") {
      nav.classList.add("show-focus-ring");
      nav.querySelector(`[data-category-index="${sectionIndex}"]`)?.focus();
    }
    return;
  }
  const nextCards = Array.from(nextSection.querySelectorAll(".app-card"));
  const target = nextCards[Math.min(position, nextCards.length - 1)];
  if (target) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: "auto", block: "nearest" });
  }
}

function moveNavFocus(button, direction) {
  const buttons = Array.from(nav.querySelectorAll("button"));
  const index = buttons.indexOf(button);
  if (direction === "down") {
    nav.classList.remove("show-focus-ring");
    // Moving focus is not a category selection. Keep the current category visible.
    const section = visibleSections[Number(button.dataset.categoryIndex)];
    const firstCard = section?.querySelector(".app-card");
    if (firstCard) {
      firstCard.focus({ preventScroll: true });
      scrollCardIntoView(firstCard, "right");
    }
    return;
  }
  const next = buttons[index + (direction === "right" ? 1 : -1)];
  if (next) next.focus({ preventScroll: true });
}

$("searchToggle").addEventListener("click", () => {
  $("searchWrap").classList.remove("hidden");
  $("searchToggle").classList.add("hidden");
  $("searchClose").classList.remove("hidden");
  $("search").focus();
});
$("searchClose").addEventListener("click", () => {
  $("searchWrap").classList.add("hidden");
  $("searchToggle").classList.remove("hidden");
  $("searchClose").classList.add("hidden");
  $("search").value = "";
  render(selectedCategoryIndex === null ? appData : [appData[selectedCategoryIndex]],
    selectedCategoryIndex === null ? appData.map((_, i) => i) : [selectedCategoryIndex], false);
  content.querySelector(".app-card")?.focus();
});
$("search").addEventListener("input", event => searchApps(event.target.value.toLocaleLowerCase().trim()));

window.mihdBack = () => {
  if (!$("downloadOverlay").classList.contains("hidden")) {
    $("downloadCancel").click();
  } else if (!$("searchWrap").classList.contains("hidden")) {
    $("searchClose").click();
  } else if (selectedCategoryIndex !== null) {
    showAllCategories();
  } else if (activeCard && document.contains(activeCard)) {
    activeCard.focus();
  } else {
    nav.querySelector("button")?.focus();
  }
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape" || event.key === "Backspace") {
    event.preventDefault();
    window.mihdBack();
    return;
  }
  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    const card = document.activeElement?.closest?.(".app-card");
    if (card) {
      event.preventDefault();
      moveCardFocus(card, {
        ArrowLeft: "left", ArrowRight: "right",
        ArrowUp: "up", ArrowDown: "down"
      }[event.key]);
      return;
    }
    const navButton = document.activeElement?.closest?.("#nav button");
    if (navButton) {
      event.preventDefault();
      moveNavFocus(navButton, event.key === "ArrowRight" ? "right" :
        event.key === "ArrowLeft" ? "left" : "down");
    }
  }
});

function load() {
  try {
    if (!window.MiHD || typeof window.MiHD.getAppsJson !== "function") {
      throw new Error("Không tìm thấy cầu nối Android MiHD.getAppsJson()");
    }
    const raw = window.MiHD.getAppsJson();
    if (!raw) throw new Error("Android không trả về dữ liệu apps.json");
    appData = JSON.parse(raw);
    if (!Array.isArray(appData)) throw new Error("apps.json không có cấu trúc mảng");
    makeNav();
    selectedCategoryIndex = appData.length ? 0 : null;
    if (selectedCategoryIndex !== null) {
      setGlow(0);
      render([appData[0]], [0], true);
    } else {
      render([], [], false);
    }
  } catch (error) {
    console.error("MiHD Store data load failed:", error);
    content.innerHTML = '<div class="empty">Không đọc được dữ liệu ứng dụng: ' + safe(error.message || error) + '</div>';
  }
}
load();
