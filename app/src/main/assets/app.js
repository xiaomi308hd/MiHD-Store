let appData=[],currentApp=null,allCards=[];
const $=id=>document.getElementById(id);
const nav=$("nav"),content=$("content"),ambient=$("ambient");
const categories=["Khuyên dùng","Ứng dụng","Trò chơi","Truyền hình","Phim","Giọng nói","Camera","Tiện ích"];
const palettes=[["245,158,11","124,58,237"],["34,211,238","59,130,246"],["236,72,153","124,58,237"],["16,185,129","6,182,212"],["249,115,22","217,70,239"],["99,102,241","6,182,212"]];
function setGlow(i){let p=palettes[i%palettes.length];ambient.style.background=`radial-gradient(ellipse at 22% 5%,rgba(${p[0]},.34),transparent 30%),radial-gradient(ellipse at 78% 8%,rgba(${p[1]},.42),transparent 34%),radial-gradient(ellipse at 50% 40%,rgba(${p[0]},.12),transparent 30%)`;document.documentElement.style.setProperty("--accent",`rgb(${p[1]})`)}
function safe(v){return String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function categoryType(name){let n=(name||"").toLowerCase();if(n.includes("youtube"))return "Ứng dụng";if(n.includes("truyền hình"))return "Truyền hình";if(n.includes("phim")||n.includes("giải trí"))return "Phim";if(n.includes("thể thao"))return "Trò chơi";if(n.includes("camera"))return "Camera";if(n.includes("tiện ích"))return "Tiện ích";if(n.includes("google tv"))return "Ứng dụng";return "Ứng dụng"}
function makeCard(app,cat,index){let card=document.createElement("article");card.className="app-card";card.tabIndex=0;card.dataset.index=index;card.innerHTML=`<div class="thumb"><img src="${safe(app.thumbnail||"")}" alt="" onerror="this.style.opacity=0"></div><div class="app-info"><div class="app-name">${safe(app.name)}</div><div class="app-sub">${safe(cat)}</div><div class="app-size">Chọn để cài đặt</div></div>`;card.addEventListener("focus",()=>{currentApp=app;setGlow(index);$("hero").querySelector("h1").textContent=app.name;$("hero").querySelector("p").textContent=cat;$("heroMeta").textContent="Ứng dụng từ Store Main";$("heroInstall").onclick=()=>install(app);$("heroDetails").onclick=()=>showDetail(app,cat);document.querySelectorAll(".app-card").forEach(c=>c.classList.remove("selected"));card.classList.add("selected")});card.addEventListener("click",()=>showDetail(app,cat));card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();showDetail(app,cat)}});return card}
function install(app){if(!app.file){alert("Ứng dụng chưa có liên kết APK.");return}if(window.MiHD&&MiHD.installApk){MiHD.installApk(app.file)}else{window.open(app.file,"_blank")}}
function showDetail(app,cat){currentApp=app;$("detailImage").src=app.thumbnail||"";$("detailName").textContent=app.name;$("detailCategory").textContent=cat;$("detailInstall").onclick=()=>install(app);$("detail").classList.remove("hidden");$("detailClose").focus()}
function closeDetail(){$("detail").classList.add("hidden")}
$("detailClose").onclick=closeDetail;
function makeNav(){categories.forEach((c,i)=>{let b=document.createElement("button");b.textContent=c;b.tabIndex=0;b.onclick=()=>{let target=document.querySelector(`[data-kind="${c}"]`);if(target)target.scrollIntoView({behavior:"smooth",block:"start"});nav.querySelectorAll("button").forEach(x=>x.classList.remove("active"));b.classList.add("active");setGlow(i)};nav.appendChild(b)})}
function render(data){content.innerHTML="";allCards=[];let grouped={};data.forEach(cat=>{(cat.apps||[]).forEach(app=>{if(!app||!app.name)return;let kind=categoryType(cat.category);(grouped[kind]??=[]).push({app,category:cat.category})})});let order=["Ứng dụng","Trò chơi","Truyền hình","Phim","Giọng nói","Camera","Tiện ích"];order.forEach((kind,k)=>{let items=grouped[kind]||[];if(!items.length)return;let section=document.createElement("section");section.className="category";section.dataset.kind=kind;section.innerHTML=`<div class="category-head"><h2>${kind==="Ứng dụng"?"✦":kind==="Truyền hình"?"▣":kind==="Phim"?"▶":"✧"} ${kind}</h2><span>${items.length} ứng dụng</span></div><div class="app-row"></div>`;let row=section.querySelector(".app-row");items.forEach(({app,category},i)=>{let card=makeCard(app,category,allCards.length);row.appendChild(card);allCards.push(card)});content.appendChild(section)});if(!allCards.length)content.innerHTML='<div class="empty">Không có ứng dụng để hiển thị.</div>';let featured=data.flatMap(c=>c.apps||[])[0];if(featured){currentApp=featured;$("heroInstall").onclick=()=>install(featured);$("heroDetails").onclick=()=>showDetail(featured,"Ứng dụng nổi bật")}}
function searchApps(q){let filtered=appData.map(c=>({category:c.category,apps:(c.apps||[]).filter(a=>(a.name||"").toLowerCase().includes(q))}));render(filtered)}
$("searchToggle").onclick=()=>{$("searchWrap").classList.remove("hidden");$("searchToggle").classList.add("hidden");$("searchClose").classList.remove("hidden");$("search").focus()};
$("searchClose").onclick=()=>{$("searchWrap").classList.add("hidden");$("searchToggle").classList.remove("hidden");$("searchClose").classList.add("hidden");$("search").value="";render(appData)};
$("search").addEventListener("input",e=>searchApps(e.target.value.toLowerCase().trim()));
window.mihdBack=()=>{if(!$("detail").classList.contains("hidden"))closeDetail();else if(!$("searchWrap").classList.contains("hidden"))$("searchClose").click();else nav.querySelector("button")?.focus()};
document.addEventListener("keydown",e=>{if(e.key==="Escape"||e.key==="Backspace"){if(!$("detail").classList.contains("hidden"))closeDetail()}});
function load(){
  try {
    // Android WebView opens this page from file:///android_asset.
    // Read the bundled JSON through the native bridge to avoid file:// CORS restrictions.
    if (!window.MiHD || typeof window.MiHD.getAppsJson !== "function") {
      throw new Error("Không tìm thấy cầu nối Android MiHD.getAppsJson()");
    }
    const raw = window.MiHD.getAppsJson();
    if (!raw) throw new Error("Android không trả về dữ liệu apps.json");
    appData = JSON.parse(raw);
    if (!Array.isArray(appData)) {
      throw new Error(appData && appData.__loadError ? appData.__loadError : "apps.json không có cấu trúc mảng");
    }
    makeNav();
    render(appData);
  } catch (e) {
    console.error("MiHD Store data load failed:", e);
    content.innerHTML = '<div class="empty">Không đọc được dữ liệu ứng dụng: ' + safe(e.message || e) + '</div>';
  }
}
load();
