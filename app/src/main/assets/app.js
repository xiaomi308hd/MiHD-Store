if (window.NodeList && !NodeList.prototype.forEach) NodeList.prototype.forEach = Array.prototype.forEach;
if (!Element.prototype.matches) Element.prototype.matches = Element.prototype.webkitMatchesSelector;
if (!Element.prototype.closest) Element.prototype.closest = function (sel) {
  var el = this;
  while (el && el.nodeType === 1) {
    if (el.matches(sel)) return el;
    el = el.parentNode;
  }
  return null;
};
var appData = [];
var activeCard = null;
var visibleSections = [];
var selectedCategoryIndex = 0;
var activeDownloadId = -1;
var downloadPollTimer = null;
var currentRaw = "";
var lastBack = 0;
var stateSaveTimer = null;
var $ = function $(id) {
  return document.getElementById(id);
};
var nav = $("nav");
var content = $("content");
var ambient = $("ambient");
var palettes = [["245,158,11", "124,58,237"], ["34,211,238", "59,130,246"], ["236,72,153", "124,58,237"], ["16,185,129", "6,182,212"], ["249,115,22", "217,70,239"], ["99,102,241", "6,182,212"], ["20,184,166", "14,116,144"], ["244,114,182", "147,51,234"], ["251,191,36", "79,70,229"]];
function safe(value) {
  return String(value !== null && value !== void 0 ? value : "").replace(/[&<>"']/g, function (c) {
    return {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;"
    }[c];
  });
}
var glowTimer = null;
var glowIndex = -1;
function setGlow(index) {
  clearTimeout(glowTimer);
  glowTimer = setTimeout(function () {
    applyGlow(Math.abs(index) % palettes.length);
  }, 180);
}
function applyGlow(index) {
  if (index === glowIndex) return;
  glowIndex = index;
  var p = palettes[index];
  var toDark = function toDark(rgb, lift) {
    return rgb.split(",").map(function (v) {
      return Math.round(Number(v) * 0.11 + lift);
    }).join(",");
  };
  ambient.style.setProperty("--glow-a", p[0]);
  ambient.style.setProperty("--glow-b", p[1]);
  document.documentElement.style.setProperty("--accent", "rgb(".concat(p[1], ")"));
  document.documentElement.style.setProperty("--bg-a", "rgb(".concat(toDark(p[0], 5), ")"));
  document.documentElement.style.setProperty("--bg-b", "rgb(".concat(toDark(p[1], 8), ")"));
}
function toast(message) {
  var el = $("toast");
  if (!el) return;
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(window.__mihdToastTimer);
  window.__mihdToastTimer = setTimeout(function () {
    return el.classList.remove("show");
  }, 2600);
}
function fileName(url) {
  var name = String(url).split("?")[0].split("/").pop();
  try {
    return decodeURIComponent(name);
  } catch (error) {
    return name;
  }
}
function showDownloadInfo(app) {
  var group = appData.filter(function (item) {
    return item.apps.indexOf(app) !== -1;
  })[0];
  var thumb = $("downloadThumb");
  thumb.style.display = app.thumbnail ? "" : "none";
  thumb.onerror = function () {
    thumb.style.display = "none";
  };
  thumb.src = app.thumbnail || "";
  $("downloadName").textContent = app.name || "Ứng dụng";
  $("downloadCategory").textContent = (group ? group.category : "") + (app.version ? " · Phiên bản " + app.version : "");
  $("downloadFile").textContent = "Tệp: " + fileName(app.file);
  $("downloadDescription").textContent = app.description || "";
}
function showDownloadOverlay(app) {
  showDownloadInfo(app);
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
  var units = ["B", "KB", "MB", "GB"];
  var value = bytes,
    unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return "".concat(value.toFixed(unit ? 1 : 0), " ").concat(units[unit]);
}

function getDownloadCounts() {
  try { return JSON.parse(localStorage.getItem("mihdDownloadCounts") || "{}") || {}; }
  catch (error) { return {}; }
}
function recordDownload(app) {
  if (!app || !app.name) return;
  try {
    var counts = getDownloadCounts();
    counts[app.name] = Number(counts[app.name] || 0) + 1;
    localStorage.setItem("mihdDownloadCounts", JSON.stringify(counts));
  } catch (error) {}
}
function getAllRecommendedCandidates(data) {
  var apps = [];
  data.forEach(function (category) {
    if (/kho\s*ứng\s*dụng/i.test(String(category.category || "").replace(/[📦]/g, ""))) return;
    (category.apps || []).forEach(function (app) {
      if (app && app.name && !apps.some(function (item) { return item.name === app.name; })) apps.push(app);
    });
  });
  return apps;
}
function arrangeCatalog(data) {
  var storeCategory = null;
  var otherCategories = [];
  data.forEach(function (category) {
    var name = String(category.category || "");
    if (!storeCategory && /kho\s*ứng\s*dụng/i.test(name.replace(/[📦]/g, ""))) storeCategory = category;
    else otherCategories.push(category);
  });
  var allApps = getAllRecommendedCandidates(otherCategories);
  var savedNames = null;
  try {
    var raw = localStorage.getItem("mihdRecommendedApps");
    if (raw !== null) savedNames = JSON.parse(raw);
  } catch (error) { savedNames = null; }
  var recommended;
  if (Array.isArray(savedNames)) {
    recommended = savedNames.map(function (name) {
      return allApps.find(function (app) { return app.name === name; });
    }).filter(Boolean);
  } else {
    var counts = getDownloadCounts();
    recommended = allApps.slice().sort(function (a, b) {
      return Number(counts[b.name] || 0) - Number(counts[a.name] || 0);
    }).slice(0, 12);
  }
  var result = [{ category: "⭐ Khuyên Dùng", apps: recommended }].concat(otherCategories);
  if (storeCategory) result.push(storeCategory);
  return result;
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
    var id = Number(window.MiHD.startDownload(String(app.file)));
    if (!Number.isFinite(id) || id < 0) {
      $("downloadStatus").textContent = "Không thể bắt đầu tải xuống.";
      $("downloadBytes").textContent = "Kiểm tra kết nối mạng hoặc liên kết APK.";
      $("downloadCancel").textContent = "Đóng";
      return;
    }
    recordDownload(app);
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
    var raw = window.MiHD.getDownloadStatus(activeDownloadId);
    var state = JSON.parse(raw || "{}");
    var progress = Math.max(0, Math.min(100, Number(state.progress || 0)));
    $("downloadPercent").textContent = state.total > 0 ? "".concat(progress, "%") : "…";
    $("downloadBar").style.width = "".concat(progress, "%");
    if (state.total > 0) {
      $("downloadBytes").textContent = "".concat(formatBytes(state.downloaded), " / ").concat(formatBytes(state.total));
    } else {
      $("downloadBytes").textContent = formatBytes(state.downloaded || 0);
    }
    if (state.status === "RUNNING" || state.status === "PENDING" || state.status === "PAUSED") {
      $("downloadStatus").textContent = state.status === "PAUSED" ? "Tải xuống đang tạm dừng…" : "Đang tải ứng dụng…";
    } else if (state.status === "SUCCESSFUL") {
      $("downloadPercent").textContent = "100%";
      $("downloadBar").style.width = "100%";
      $("downloadStatus").textContent = "Tải hoàn tất · Đang mở trình cài đặt Android…";
      $("downloadBytes").textContent = formatBytes(state.total || state.downloaded);
      clearInterval(downloadPollTimer);
      downloadPollTimer = null;
      var completedId = activeDownloadId;
      if (window.MiHD.installDownloadedApk) {
        saveState();
        window.MiHD.installDownloadedApk(completedId);
      } else {
        $("downloadStatus").textContent = "Đã tải xong nhưng APK cũ chưa hỗ trợ mở bộ cài đặt. Hãy cập nhật ứng dụng MiHD Store.";
      }
      activeDownloadId = -1;
      window.setTimeout(hideDownloadOverlay, 3500);
    } else if (state.status === "FAILED") {
      var _state$reason;
      clearInterval(downloadPollTimer);
      downloadPollTimer = null;
      activeDownloadId = -1;
      $("downloadStatus").textContent = "Tải ứng dụng thất bại.";
      $("downloadBytes").textContent = "M\xE3 l\u1ED7i: ".concat((_state$reason = state.reason) !== null && _state$reason !== void 0 ? _state$reason : "không xác định");
      $("downloadCancel").textContent = "Đóng";
    }
  } catch (error) {
    $("downloadStatus").textContent = "Đang kiểm tra tiến trình tải…";
  }
}
$("downloadCancel").addEventListener("click", function () {
  var _window$MiHD;
  if (activeDownloadId >= 0 && (_window$MiHD = window.MiHD) !== null && _window$MiHD !== void 0 && _window$MiHD.cancelDownload) {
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
function markCategory(index) {
  nav.querySelectorAll("button").forEach(function (button) {
    button.classList.toggle("active", Number(button.dataset.categoryIndex) === index);
  });
}
function sectionOf(index) {
  return content.querySelector('.category[data-category-index="' + index + '"]');
}
function findCard(index, name) {
  var section = sectionOf(index) || content;
  var cards = section.querySelectorAll(".app-card");
  for (var i = 0; i < cards.length; i++) {
    if (cards[i].dataset.name === name) return cards[i];
  }
  return cards[0];
}
function focusCard(card) {
  if (!card) return;
  card.focus({ preventScroll: true });
  ensureVisible(card);
}
function renderAll() {
  render(appData, appData.map(function (_, index) {
    return index;
  }), false);
}

// Cuộn đến hàng của danh mục và chọn ứng dụng trong hàng đó
function selectCategory(index, appName) {
  if (!appData[index]) return;
  if (searchOpen()) $("searchClose").click();
  var card = findCard(index, appName);
  if (!card) return;
  selectedCategoryIndex = index;
  markCategory(index);
  keepCategoryVisible(nav.querySelector('[data-category-index="' + index + '"]'));
  card.focus();
  var section = card.closest(".category");
  window.scrollBy(0, section.getBoundingClientRect().top - 8);
  ensureVisible(card);
}
function focusNav() {
  window.scrollTo(0, 0);
  var button = nav.querySelector('[data-category-index="' + selectedCategoryIndex + '"]');
  if (button) button.focus();
  saveState();
}
function keepCategoryVisible(button) {
  if (!button || !nav) return;
  window.requestAnimationFrame(function () {
    var dockRect = nav.getBoundingClientRect();
    var itemRect = button.getBoundingClientRect();
    var inset = 10;
    var target = nav.scrollLeft;
    if (itemRect.left < dockRect.left + inset) {
      target -= dockRect.left + inset - itemRect.left;
    } else if (itemRect.right > dockRect.right - inset) {
      target += itemRect.right - dockRect.right + inset;
    }
    nav.scrollLeft = Math.max(0, target);
  });
}
function recommendedOrder() {
  return appData[0] && appData[0].category === "⭐ Khuyên Dùng" ? appData[0].apps.slice() : [];
}
function allCatalogApps() {
  var apps = [];
  appData.forEach(function (category, index) {
    if (index === 0 || /kho\s*ứng\s*dụng/i.test(String(category.category || "").replace(/[📦]/g, ""))) return;
    (category.apps || []).forEach(function (app) {
      if (app && app.name && !apps.some(function (item) { return item.name === app.name; })) apps.push(app);
    });
  });
  return apps;
}
function saveRecommendedSelection(list) {
  appData[0].apps = list;
  try { localStorage.setItem("mihdRecommendedApps", JSON.stringify(list.map(function (app) { return app.name; }))); } catch (error) {}
}
function openRecommendedManager() {
  var selected = recommendedOrder();
  var selectedNames = selected.map(function (app) { return app.name; });
  var all = allCatalogApps();
  var ordered = selected.concat(all.filter(function (app) { return selectedNames.indexOf(app.name) === -1; }));
  var overlay = $("recommendManager");
  var body = $("recommendList");
  body.innerHTML = "";
  ordered.forEach(function (app) {
    var selectedIndex = selectedNames.indexOf(app.name);
    var item = document.createElement("div");
    item.className = "recommend-item" + (selectedIndex >= 0 ? " is-selected" : "");
    var name = document.createElement("span");
    name.className = "recommend-name";
    name.textContent = app.name;
    var toggle = document.createElement("button");
    toggle.type = "button";
    toggle.className = "recommend-toggle";
    toggle.textContent = selectedIndex >= 0 ? "✓ Đang chọn" : "+ Thêm";
    toggle.setAttribute("aria-label", selectedIndex >= 0 ? "Bỏ khỏi Khuyên Dùng: " + app.name : "Thêm vào Khuyên Dùng: " + app.name);
    toggle.addEventListener("click", function () {
      var next = recommendedOrder();
      var at = next.findIndex(function (entry) { return entry.name === app.name; });
      if (at >= 0) next.splice(at, 1); else next.push(app);
      saveRecommendedSelection(next);
      openRecommendedManager();
    });
    item.appendChild(name);
    if (selectedIndex >= 0) {
      var up = document.createElement("button");
      up.type = "button"; up.textContent = "▲"; up.disabled = selectedIndex === 0;
      up.setAttribute("aria-label", "Đưa lên: " + app.name);
      up.addEventListener("click", function () { moveRecommended(selectedIndex, -1); });
      var down = document.createElement("button");
      down.type = "button"; down.textContent = "▼"; down.disabled = selectedIndex === selected.length - 1;
      down.setAttribute("aria-label", "Đưa xuống: " + app.name);
      down.addEventListener("click", function () { moveRecommended(selectedIndex, 1); });
      item.appendChild(up); item.appendChild(down);
    }
    item.appendChild(toggle);
    body.appendChild(item);
  });
  overlay.classList.remove("hidden");
  var first = body.querySelector(".recommend-toggle") || body.querySelector("button:not(:disabled)");
  if (first) first.focus(); else $("recommendClose").focus();
}
function moveRecommended(index, direction) {
  var list = recommendedOrder();
  var target = index + direction;
  if (target < 0 || target >= list.length) return;
  var temp = list[index]; list[index] = list[target]; list[target] = temp;
  saveRecommendedSelection(list);
  openRecommendedManager();
}
function closeRecommendedManager() {
  $("recommendManager").classList.add("hidden");
  renderAll();
  var manageButton = sectionOf(0) && sectionOf(0).querySelector(".manage-recommend");
  if (manageButton) manageButton.focus();
  else focusCard(content.querySelector(".app-card"));
}
$("recommendClose").addEventListener("click", closeRecommendedManager);

function makeNav() {
  nav.innerHTML = "";
  appData.forEach(function (category, index) {
    var button = document.createElement("button");
    button.type = "button";
    button.textContent = category.category || "Danh mục";
    button.dataset.categoryIndex = index;
    button.tabIndex = 0;
    if (index === selectedCategoryIndex) button.classList.add("active");
    button.addEventListener("focus", function () {
      setGlow(index);
      keepCategoryVisible(button);
    });
    button.addEventListener("click", function () {
      return selectCategory(index);
    });
    nav.appendChild(button);
  });
}
function makeCard(app, categoryName, flatIndex, sectionIndex) {
  var card = document.createElement("article");
  card.className = "app-card";
  card.tabIndex = 0;
  card.dataset.index = flatIndex;
  card.dataset.section = sectionIndex;
  card.dataset.name = app.name;
  card.innerHTML = "\n    <div class=\"thumb\"><img data-src=\"".concat(safe(app.thumbnail || ""), "\" alt=\"").concat(safe(app.name || ""), "\"></div>\n    <div class=\"app-info\">\n      <div class=\"app-name\">").concat(safe(app.name), "</div>\n      <div class=\"app-sub\">").concat(safe(categoryName), "</div>\n      <div class=\"app-size\">OK \xB7 T\u1EA3i v\xE0 c\xE0i \u0111\u1EB7t</div>\n    </div>");
  card.addEventListener("focus", function () {
    activeCard = card;
    setGlow(flatIndex);
    if (selectedCategoryIndex !== sectionIndex) {
      selectedCategoryIndex = sectionIndex;
      markCategory(sectionIndex);
      keepCategoryVisible(nav.querySelector('[data-category-index="' + sectionIndex + '"]'));
    }
    saveState();
  });
  card.addEventListener("click", function () {
    return startDownload(app);
  });
  card.addEventListener("keydown", function (event) {
    if (event.keyCode === 13 || event.keyCode === 32) {
      event.preventDefault();
      startDownload(app);
    }
  });
  card.querySelector("img").addEventListener("error", function (event) {
    event.currentTarget.style.visibility = "hidden";
  });
  return card;
}
var thumbTimer = null;
function loadThumbs() {
  thumbTimer = null;
  var maxTop = window.innerHeight * 1.8;
  var maxLeft = window.innerWidth * 1.5;
  var rows = content.querySelectorAll(".app-row");
  for (var r = 0; r < rows.length; r++) {
    var rect = rows[r].getBoundingClientRect();
    if (rect.top > maxTop || rect.bottom < -window.innerHeight) continue;
    var images = rows[r].querySelectorAll("img[data-src]");
    for (var i = 0; i < images.length; i++) {
      if (images[i].parentNode.getBoundingClientRect().left > maxLeft) break;
      images[i].src = images[i].getAttribute("data-src");
      images[i].removeAttribute("data-src");
    }
  }
}
function scheduleThumbs() {
  if (thumbTimer === null) thumbTimer = setTimeout(loadThumbs, 100);
}
// capture = true để bắt cả cuộn ngang của từng hàng
document.addEventListener("scroll", function () {
  scheduleThumbs();
  // Lưu vị trí cuộn để quay lại đúng khu vực sau khi Android đóng trình cài đặt.
  if (stateSaveTimer !== null) clearTimeout(stateSaveTimer);
  stateSaveTimer = setTimeout(function () {
    stateSaveTimer = null;
    saveState();
  }, 250);
}, true);
window.addEventListener("resize", scheduleThumbs);
function render(data) {
  var categoryIndices = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : data.map(function (_, index) {
    return index;
  });
  var focusFirst = arguments.length > 2 && arguments[2] !== undefined ? arguments[2] : true;
  content.innerHTML = "";
  visibleSections = [];
  var flatIndex = 0;
  data.forEach(function (category, dataIndex) {
    var categoryIndex = categoryIndices[dataIndex];
    var apps = Array.isArray(category.apps) ? category.apps : [];
    if (!apps.length) return;
    var categoryName = category.category || "Danh mục";
    var section = document.createElement("section");
    section.className = "category";
    section.dataset.categoryIndex = categoryIndex;
    section.innerHTML = "\n      <div class=\"category-head\">\n        <h2>".concat(safe(categoryName), "</h2>\n        <span>").concat(apps.length, " \u1EE9ng d\u1EE5ng</span>\n        ").concat(categoryIndex === 0 && categoryName === "⭐ Khuyên Dùng" ? '<button class="manage-recommend" type="button">Sắp xếp</button>' : "", "\n      </div>\n      <div class=\"app-row\" role=\"list\"></div>");
    var manageButton = section.querySelector(".manage-recommend");
    if (manageButton) manageButton.addEventListener("click", openRecommendedManager);
    var row = section.querySelector(".app-row");
    apps.forEach(function (app) {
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
  scheduleThumbs();
  if (focusFirst) {
    var first = content.querySelector(".app-card");
    window.setTimeout(function () {
      return first === null || first === void 0 ? void 0 : first.focus();
    }, 40);
  }
}
function searchApps(keyword) {
  var indices = appData.map(function (_, index) {
    return index;
  });
  var filtered = indices.map(function (index) {
    return {
      category: appData[index].category,
      apps: (appData[index].apps || []).filter(function (app) {
        return String(app.name || "").toLocaleLowerCase().includes(keyword);
      })
    };
  });
  render(filtered, indices, false);
}
function ensureVisible(card) {
  var row = card.parentNode;
  var rowRect = row.getBoundingClientRect();
  var cardRect = card.getBoundingClientRect();
  if (cardRect.left < rowRect.left + 8) {
    row.scrollLeft -= rowRect.left + 8 - cardRect.left;
  } else if (cardRect.right > rowRect.right - 8) {
    row.scrollLeft += cardRect.right - rowRect.right + 8;
  }
  var rect = row.parentNode.getBoundingClientRect();
  if (rect.bottom > window.innerHeight - 12) {
    window.scrollBy(0, rect.bottom - window.innerHeight + 24);
  } else if (rect.top < 8) {
    window.scrollBy(0, rect.top - 16);
  }
}
function searchOpen() {
  return !$("searchWrap").classList.contains("hidden");
}
function downloadOpen() {
  return !$("downloadOverlay").classList.contains("hidden");
}
function moveCardFocus(card, direction) {
  var cards = Array.prototype.slice.call(card.parentNode.querySelectorAll(".app-card"));
  var position = cards.indexOf(card);
  if (direction === "left" || direction === "right") {
    focusCard(cards[position + (direction === "right" ? 1 : -1)]);
    return;
  }
  var section = card.closest(".category");
  var nextSection = direction === "down" ? section.nextElementSibling : section.previousElementSibling;
  if (!nextSection) {
    if (direction === "up") {
      if (searchOpen()) $("search").focus();else focusNav();
    }
    return;
  }
  var nextCards = nextSection.querySelectorAll(".app-card");
  focusCard(nextCards[Math.min(position, nextCards.length - 1)]);
}
function moveNavFocus(button, direction) {
  var buttons = Array.prototype.slice.call(nav.querySelectorAll("button"));
  var index = buttons.indexOf(button);
  if (direction === "down") {
    var categoryIndex = Number(button.dataset.categoryIndex);
    if (categoryIndex === 0) {
      var manageButton = sectionOf(0) && sectionOf(0).querySelector(".manage-recommend");
      if (manageButton) {
        manageButton.focus();
        return;
      }
    }
    focusCard(activeCard && document.contains(activeCard) ? activeCard : content.querySelector(".app-card"));
    return;
  }
  var next = buttons[index + (direction === "right" ? 1 : -1)];
  if (next) next.focus();else if (direction === "right") $(searchOpen() ? "searchClose" : "searchToggle").focus();
}
$("searchToggle").addEventListener("click", function () {
  $("searchWrap").classList.remove("hidden");
  $("searchToggle").classList.add("hidden");
  $("searchClose").classList.remove("hidden");
  $("search").focus();
});
$("searchClose").addEventListener("click", function () {
  var _content$querySelecto;
  $("searchWrap").classList.add("hidden");
  $("searchToggle").classList.remove("hidden");
  $("searchClose").classList.add("hidden");
  $("search").value = "";
  clearTimeout(searchTimer);
  renderAll();
  (_content$querySelecto = content.querySelector(".app-card")) === null || _content$querySelecto === void 0 || _content$querySelecto.focus();
});
var searchTimer = null;
$("search").addEventListener("input", function (event) {
  var keyword = event.target.value.toLocaleLowerCase().trim();
  clearTimeout(searchTimer);
  searchTimer = setTimeout(function () {
    if (searchOpen()) searchApps(keyword);
  }, 200);
});
window.mihdBack = function () {
  var focused = document.activeElement;
  if (!$("recommendManager").classList.contains("hidden")) {
    closeRecommendedManager();
  } else if (downloadOpen()) {
    $("downloadCancel").click();
  } else if (searchOpen()) {
    $("searchClose").click();
  } else if (focused && focused.closest && focused.closest(".app-card")) {
    focusNav();
  } else if (Date.now() - lastBack < 2500) {
    window.MiHD.exitApp();
  } else {
    lastBack = Date.now();
    toast("Bấm Quay lại lần nữa để thoát");
  }
};
var arrows = {
  37: "left",
  38: "up",
  39: "right",
  40: "down"
};
var lastMove = 0;
function recommendManagerOpen() {
  return !$("recommendManager").classList.contains("hidden");
}
function moveRecommendManagerFocus(direction) {
  var overlay = $("recommendManager");
  var rows = Array.prototype.slice.call(overlay.querySelectorAll(".recommend-item"));
  var closeButton = $("recommendClose");
  var focused = document.activeElement;
  if (focused === closeButton) {
    if (direction === "up" && rows.length) {
      var lastRowButtons = rows[rows.length - 1].querySelectorAll("button:not(:disabled)");
      if (lastRowButtons.length) lastRowButtons[lastRowButtons.length - 1].focus();
    }
    return;
  }
  var row = focused && focused.closest ? focused.closest(".recommend-item") : null;
  if (!row) {
    closeButton.focus();
    return;
  }
  var rowIndex = rows.indexOf(row);
  var buttons = Array.prototype.slice.call(row.querySelectorAll("button:not(:disabled)"));
  var buttonIndex = buttons.indexOf(focused);
  if (direction === "left" || direction === "right") {
    var nextIndex = buttonIndex + (direction === "right" ? 1 : -1);
    if (buttons[nextIndex]) buttons[nextIndex].focus();
    return;
  }
  var nextRowIndex = rowIndex + (direction === "down" ? 1 : -1);
  if (nextRowIndex < 0) {
    var firstCategory = nav.querySelector('[data-category-index="0"]');
    if (firstCategory) firstCategory.focus();
    return;
  }
  if (nextRowIndex >= rows.length) {
    closeButton.focus();
    return;
  }
  var nextButtons = rows[nextRowIndex].querySelectorAll("button:not(:disabled)");
  if (nextButtons.length) nextButtons[Math.min(Math.max(buttonIndex, 0), nextButtons.length - 1)].focus();
}
document.addEventListener("keydown", function (event) {
  // Giữ phím trên remote: giới hạn nhịp để không dồn lệnh gây khựng
  if (arrows[event.keyCode]) {
    var now = Date.now();
    if (event.repeat && now - lastMove < 90) {
      event.preventDefault();
      return;
    }
    lastMove = now;
  }
  var focused = document.activeElement;
  var typing = focused === $("search");
  if (event.keyCode === 27 || event.keyCode === 8 && !typing) {
    event.preventDefault();
    window.mihdBack();
    return;
  }
  var direction = arrows[event.keyCode];
  if (!direction) return;
  if (recommendManagerOpen()) {
    event.preventDefault();
    moveRecommendManagerFocus(direction);
    return;
  }
  if (downloadOpen()) {
    event.preventDefault();
    $("downloadCancel").focus();
    return;
  }
  var card = focused && focused.closest && focused.closest(".app-card");
  if (card) {
    event.preventDefault();
    moveCardFocus(card, direction);
  } else if (focused && focused.classList && focused.classList.contains("manage-recommend")) {
    event.preventDefault();
    if (direction === "up") {
      var firstNavButton = nav.querySelector('[data-category-index="0"]');
      if (firstNavButton) firstNavButton.focus();
    } else if (direction === "down") {
      focusCard(sectionOf(0) && sectionOf(0).querySelector(".app-card"));
    }
  } else if (focused && focused.parentNode === nav) {
    event.preventDefault();
    moveNavFocus(focused, direction);
  } else if (focused === $("searchToggle") || focused === $("searchClose")) {
    event.preventDefault();
    if (direction === "left") {
      if (searchOpen()) $("search").focus();else if (nav.lastElementChild) nav.lastElementChild.focus();
    } else if (direction === "down") {
      if (searchOpen()) $("search").focus();else focusCard(content.querySelector(".app-card"));
    }
  } else if (typing) {
    if (direction === "down") {
      event.preventDefault();
      focusCard(content.querySelector(".app-card"));
    } else if (direction === "up") {
      event.preventDefault();
      $("searchClose").focus();
    }
  } else {
    event.preventDefault();
    focusNav();
  }
});
function parseCatalog(raw) {
  var data = JSON.parse(String(raw).replace(/^\uFEFF/, ""));
  if (!Array.isArray(data) || !data.length || !data.every(function (item) {
    return item && Array.isArray(item.apps);
  })) {
    throw new Error("apps.json không đúng cấu trúc");
  }
  return arrangeCatalog(data);
}
function categoryByName(name) {
  for (var i = 0; i < appData.length; i++) {
    if (appData[i].category === name) return i;
  }
  return 0;
}
function saveState() {
  if (!window.MiHD.saveState || !appData[selectedCategoryIndex]) return;
  window.MiHD.saveState(JSON.stringify({
    category: appData[selectedCategoryIndex].category,
    app: activeCard ? activeCard.dataset.name : "",
    scrollY: window.scrollY || window.pageYOffset || 0
  }));
}

// Android gọi hàm này khi tải được apps.json mới từ mạng
window.onRemoteCatalog = function (raw) {
  if (raw === currentRaw) return;
  var data;
  try {
    data = parseCatalog(raw);
  } catch (error) {
    return;
  }
  var category = appData[selectedCategoryIndex] && appData[selectedCategoryIndex].category;
  var appName = activeCard ? activeCard.dataset.name : "";
  var previousScrollY = window.scrollY || window.pageYOffset || 0;
  window.MiHD.saveCatalog(raw);
  currentRaw = raw;
  appData = data;
  if (searchOpen()) $("searchClose").click();
  selectedCategoryIndex = categoryByName(category);
  makeNav();
  renderAll();
  activeCard = findCard(selectedCategoryIndex, appName);
  window.requestAnimationFrame(function () {
    window.scrollTo(0, previousScrollY);
    if (activeCard && document.contains(activeCard)) activeCard.focus({ preventScroll: true });
    markCategory(selectedCategoryIndex);
  });
};
window.mihdResume = function () {
  if (downloadOpen()) $("downloadCancel").focus();else if (!searchOpen() && document.activeElement === document.body) {
    focusCard(activeCard && document.contains(activeCard) ? activeCard : content.querySelector(".app-card"));
  }
};
function load() {
  try {
    currentRaw = window.MiHD.getAppsJson();
    appData = parseCatalog(currentRaw);
    var state = {};
    try {
      state = JSON.parse(window.MiHD.takeState() || "{}");
    } catch (error) {
      state = {};
    }
    selectedCategoryIndex = categoryByName(state.category);
    makeNav();
    setGlow(selectedCategoryIndex);
    renderAll();
    window.setTimeout(function () {
      // Mở mới: đứng ở đầu trang. Sau khi cài: quay lại đúng hàng đang chọn.
      if (state.category) selectCategory(selectedCategoryIndex, state.app);else focusCard(content.querySelector(".app-card"));
      if (Number.isFinite(Number(state.scrollY))) {
        window.setTimeout(function () {
          window.scrollTo(0, Math.max(0, Number(state.scrollY)));
          activeCard = findCard(selectedCategoryIndex, state.app || "");
          if (activeCard) activeCard.focus({ preventScroll: true });
          markCategory(selectedCategoryIndex);
        }, 80);
      }
    }, 40);
  } catch (error) {
    content.innerHTML = '<div class="empty">Không đọc được dữ liệu ứng dụng: ' + safe(error.message || error) + '</div>';
  }
}
load();
