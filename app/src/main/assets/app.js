let appData = [];
let currentApp = null;
let activeCard = null;
let currentFlatIndex = 0;
let searchMode = false;

const $ = id => document.getElementById(id);
const nav = $("nav");
const content = $("content");
const ambient = $("ambient");
const heroImage = $("heroImage");

const palettes = [
  ["245,158,11", "124,58,237"],
  ["34,211,238", "59,130,246"],
  ["236,72,153", "124,58,237"],
  ["16,185,129", "6,182,212"],
  ["249,115,22", "217,70,239"],
  ["99,102,241", "6,182,212"],
  ["20,184,166", "14,116,144"],
  ["244,114,182", "147,51,234"],
  ["251,191,36", "79,70,229"]
];

let visibleSections = [];

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function setGlow(index) {
  const p = palettes[Math.abs(index) % palettes.length];
  ambient.style.background =
    `radial-gradient(ellipse at 20% 5%,rgba(${p[0]},.34),transparent 30%),
     radial-gradient(ellipse at 78% 8%,rgba(${p[1]},.43),transparent 34%),
     radial-gradient(ellipse at 50% 45%,rgba(${p[0]},.13),transparent 34%)`;
  document.documentElement.style.setProperty("--accent", `rgb(${p[1]})`);
  document.documentElement.style.setProperty("--accent-rgb", p[1]);
}

function updateHero(app, category, index) {
  if (!app) return;
  currentApp = app;
  currentFlatIndex = index;
  setGlow(index);

  $("hero").classList.add("changing");
  $("heroTitle").textContent = app.name || "Ứng dụng";
  $("heroDescription").textContent = app.description || category || "Ứng dụng Android TV";
  $("heroMeta").textContent = category || "Ứng dụng từ MiHD Store";

  if (heroImage) {
    const nextImage = app.thumbnail || "";
    if (heroImage.getAttribute("src") !== nextImage) {
      heroImage.classList.add("fade-out");
      window.setTimeout(() => {
        heroImage.src = nextImage;
        heroImage.alt = app.name || "Ảnh ứng dụng";
        heroImage.onload = () => heroImage.classList.remove("fade-out");
        heroImage.onerror = () => {
          heroImage.classList.remove("fade-out");
          heroImage.classList.add("image-missing");
          heroImage.removeAttribute("src");
        };
        if (heroImage.complete && heroImage.naturalWidth > 0) {
          heroImage.classList.remove("fade-out", "image-missing");
        }
      }, 100);
    } else {
      heroImage.classList.remove("fade-out", "image-missing");
    }
  }

  $("heroInstall").onclick = () => install(app);
  $("heroDetails").onclick = () => showDetail(app, category);
  $("hero").classList.remove("changing");
}

function install(app) {
  if (!app || !app.file) {
    toast("Ứng dụng này chưa có liên kết tải APK.");
    return;
  }
  if (window.MiHD && typeof window.MiHD.installApk === "function") {
    window.MiHD.installApk(app.file);
  } else {
    window.open(app.file, "_blank");
  }
}

function toast(message) {
  const el = $("toast");
  if (!el) { alert(message); return; }
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.__mihdToastTimer);
  window.__mihdToastTimer = setTimeout(() => el.classList.remove("show"), 2400);
}

function showDetail(app, category) {
  if (!app) return;
  currentApp = app;
  $("detailImage").src = app.thumbnail || "";
  $("detailName").textContent = app.name || "";
  $("detailCategory").textContent = category || "";
  $("detailInstall").onclick = () => install(app);
  $("detail").classList.remove("hidden");
  $("detailClose").focus();
}

function closeDetail() {
  $("detail").classList.add("hidden");
  if (activeCard && document.contains(activeCard)) activeCard.focus();
  else nav.querySelector("button")?.focus();
}

$("detailClose").addEventListener("click", closeDetail);

function focusCategory(index) {
  const section = visibleSections[index];
  if (!section) return;
  const first = section.querySelector(".app-card");
  if (first) {
    first.focus();
    first.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }
}

function makeNav(data) {
  nav.innerHTML = "";
  data.forEach((category, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = index === 0 ? "active" : "";
    button.textContent = category.category || "Danh mục";
    button.dataset.categoryIndex = index;
    button.tabIndex = 0;
    button.addEventListener("focus", () => {
      nav.querySelectorAll("button").forEach(item => item.classList.remove("active"));
      button.classList.add("active");
      setGlow(index);
    });
    button.addEventListener("click", () => focusCategory(index));
    button.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        focusCategory(index);
      }
    });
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
    <div class="thumb">
      <img src="${safe(app.thumbnail || "")}" alt="${safe(app.name || "")}" loading="lazy">
    </div>
    <div class="app-info">
      <div class="app-name">${safe(app.name)}</div>
      <div class="app-sub">${safe(categoryName)}</div>
      <div class="app-size">OK · Xem chi tiết</div>
    </div>`;

  card.addEventListener("focus", () => {
    activeCard = card;
    document.querySelectorAll(".app-card.selected").forEach(item => item.classList.remove("selected"));
    card.classList.add("selected");
    updateHero(app, categoryName, flatIndex);

    const navButton = nav.querySelector(`[data-category-index="${sectionIndex}"]`);
    if (navButton) {
      nav.querySelectorAll("button").forEach(item => item.classList.remove("active"));
      navButton.classList.add("active");
    }
  });

  card.addEventListener("click", () => showDetail(app, categoryName));
  card.addEventListener("keydown", event => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      showDetail(app, categoryName);
    }
  });

  const thumb = card.querySelector("img");
  thumb.addEventListener("error", () => { thumb.style.visibility = "hidden"; });
  return card;
}

function render(data) {
  content.innerHTML = "";
  visibleSections = [];
  let flatIndex = 0;

  // Preserve every category exactly as supplied by apps.json. No regrouping or renaming.
  data.forEach((category, categoryIndex) => {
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
      const card = makeCard(app, categoryName, flatIndex, categoryIndex);
      row.appendChild(card);
      flatIndex++;
    });

    if (row.children.length) {
      content.appendChild(section);
      visibleSections[categoryIndex] = section;
    }
  });

  makeNav(data);

  const firstCard = content.querySelector(".app-card");
  if (firstCard) {
    // Focus triggers the same selection handler used by the TV remote.
    setTimeout(() => firstCard.focus(), 80);
  } else {
    content.innerHTML = '<div class="empty">Không có ứng dụng trong danh mục này.</div>';
  }
}

function updateHeroFromCard(card) {
  const sectionIndex = Number(card.dataset.section || 0);
  const appIndex = Number(card.dataset.index || 0);
  const section = visibleSections[sectionIndex];
  const category = section?.querySelector(".category-head h2")?.textContent || "";
  const app = appData.flatMap(item => item.apps || [])[appIndex];
  if (app) updateHero(app, category, appIndex);
}

function searchApps(keyword) {
  const filtered = appData.map(category => ({
    category: category.category,
    apps: (category.apps || []).filter(app =>
      String(app.name || "").toLocaleLowerCase().includes(keyword)
    )
  }));
  render(filtered);
}

function moveCardFocus(card, direction) {
  const sectionIndex = Number(card.dataset.section || 0);
  const row = card.closest(".app-row");
  const cards = Array.from(row.querySelectorAll(".app-card"));
  const position = cards.indexOf(card);

  if (direction === "left" || direction === "right") {
    const next = cards[position + (direction === "right" ? 1 : -1)];
    if (next) {
      next.focus();
      next.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
      return true;
    }
    if (direction === "left") {
      nav.querySelector(`[data-category-index="${sectionIndex}"]`)?.focus();
      return true;
    }
    return false;
  }

  const step = direction === "down" ? 1 : -1;
  let nextSectionIndex = sectionIndex + step;
  while (nextSectionIndex >= 0 && nextSectionIndex < visibleSections.length && !visibleSections[nextSectionIndex]) {
    nextSectionIndex += step;
  }
  const nextSection = visibleSections[nextSectionIndex];
  if (!nextSection) {
    if (direction === "up") nav.querySelector(`[data-category-index="${sectionIndex}"]`)?.focus();
    return true;
  }
  const nextCards = Array.from(nextSection.querySelectorAll(".app-card"));
  if (!nextCards.length) return true;
  const target = nextCards[Math.min(position, nextCards.length - 1)];
  target.focus();
  target.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  return true;
}

function moveNavFocus(button, direction) {
  const buttons = Array.from(nav.querySelectorAll("button"));
  const index = buttons.indexOf(button);
  const next = buttons[index + (direction === "right" ? 1 : -1)];
  if (next) {
    next.focus();
    next.scrollIntoView({ behavior: "smooth", block: "nearest", inline: "nearest" });
  } else if (direction === "down") {
    focusCategory(index);
  }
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
  searchMode = false;
  render(appData);
});

$("search").addEventListener("input", event => {
  searchMode = true;
  searchApps(event.target.value.toLocaleLowerCase().trim());
});

window.mihdBack = () => {
  if (!$("detail").classList.contains("hidden")) {
    closeDetail();
  } else if (!$("searchWrap").classList.contains("hidden")) {
    $("searchClose").click();
  } else if (activeCard && document.contains(activeCard)) {
    activeCard.focus();
  } else {
    nav.querySelector("button")?.focus();
  }
};

document.addEventListener("keydown", event => {
  if (event.key === "Escape" || event.key === "Backspace") {
    if (!$("detail").classList.contains("hidden")) {
      event.preventDefault();
      closeDetail();
    } else if (!$("searchWrap").classList.contains("hidden")) {
      event.preventDefault();
      $("searchClose").click();
    }
    return;
  }

  if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) {
    const card = document.activeElement?.closest?.(".app-card");
    if (card) {
      event.preventDefault();
      const direction = {
        ArrowLeft: "left", ArrowRight: "right",
        ArrowUp: "up", ArrowDown: "down"
      }[event.key];
      moveCardFocus(card, direction);
      return;
    }

    const navButton = document.activeElement?.closest?.("#nav button");
    if (navButton && (event.key === "ArrowLeft" || event.key === "ArrowRight" || event.key === "ArrowDown")) {
      event.preventDefault();
      moveNavFocus(navButton, event.key === "ArrowRight" ? "right" : event.key === "ArrowLeft" ? "left" : "down");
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
    if (!Array.isArray(appData)) {
      throw new Error(appData && appData.__loadError ? appData.__loadError : "apps.json không có cấu trúc mảng");
    }
    render(appData);
  } catch (error) {
    console.error("MiHD Store data load failed:", error);
    content.innerHTML = '<div class="empty">Không đọc được dữ liệu ứng dụng: ' + safe(error.message || error) + '</div>';
  }
}

load();
