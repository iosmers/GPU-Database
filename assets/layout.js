// 全站共享布局：分组导航（桌面下拉 / 移动端折叠菜单）、页脚站点地图、返回顶部
// 每个页面在 <nav class="topnav" id="topnav"></nav> 之后同步引入本脚本，避免导航闪烁
(function () {
  "use strict";

  const GH_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.8 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.41.36.78 1.06.78 2.14 0 1.55-.01 2.8-.01 3.18 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/></svg>';

  // 单一导航数据源：新增页面只需在此登记
  const NAV = [
    { href: "index.html", label: "总览" },
    {
      label: "厂商阵营",
      items: [
        { href: "huawei.html",   label: "华为昇腾",   dot: "hw",   desc: "910B → 970 与 Atlas 超节点" },
        { href: "domestic.html", label: "国产芯片",   dot: "dom",  desc: "寒武纪 / 海光 / 沐曦 / 昆仑芯等 8 家" },
        { href: "overseas.html", label: "海外厂商",   dot: "intl", desc: "AMD / Google TPU / AWS / Intel" },
      ],
    },
    {
      label: "按用途",
      items: [
        { href: "training.html",  label: "训练卡",       desc: "海内外 49 款训练卡全阵营横评" },
        { href: "inference.html", label: "推理卡",       desc: "边缘推理与 PD 分离 Prefill 芯" },
        { href: "consumer.html",  label: "消费 / 工作站", desc: "RTX 4090 / 5090 / RTX PRO" },
      ],
    },
    {
      label: "NVIDIA 架构",
      items: [
        { href: "ampere.html",    label: "Ampere",    desc: "2020 · A100 / A800" },
        { href: "hopper.html",    label: "Hopper",    desc: "2022 · H100 / H200 / H20" },
        { href: "blackwell.html", label: "Blackwell", desc: "2024 · B200 / B300 / GB200" },
        { href: "rubin.html",     label: "Rubin",     desc: "2026 · VR200 / Rubin Ultra" },
      ],
    },
    { href: "systems.html",    label: "整机 / 超节点" },
    { href: "compare.html",    label: "综合对比", dot: "cmp" },
    { href: "calculator.html", label: "显存计算器", dot: "calc", cta: true },
  ];

  const current = (location.pathname.split("/").pop() || "index.html").toLowerCase();
  const dot = d => (d ? `<span class="nav-dot ${d}"></span>` : "");

  function renderNav(nav) {
    const items = NAV.map((n, i) => {
      if (!n.items) {
        const active = n.href === current ? " active" : "";
        const cta = n.cta ? " nav-cta" : "";
        return `<a class="nav-link${active}${cta}" href="${n.href}"${active ? ' aria-current="page"' : ""}>${dot(n.dot)}${n.label}</a>`;
      }
      const groupActive = n.items.some(c => c.href === current);
      const menu = n.items.map(c => {
        const active = c.href === current ? " active" : "";
        return `<a class="nav-menu-link${active}" href="${c.href}"${active ? ' aria-current="page"' : ""}>
            <span class="nml-title">${dot(c.dot)}${c.label}</span>
            ${c.desc ? `<span class="nml-desc">${c.desc}</span>` : ""}
          </a>`;
      }).join("");
      const curChild = n.items.find(c => c.href === current);
      return `<div class="nav-group${groupActive ? " active" : ""}">
          <button type="button" class="nav-trigger" aria-expanded="false" aria-controls="nav-menu-${i}">
            ${n.label}${curChild ? `<span class="nav-cur">· ${curChild.label}</span>` : ""}<span class="nav-caret" aria-hidden="true"></span>
          </button>
          <div class="nav-menu" id="nav-menu-${i}">${menu}</div>
        </div>`;
    }).join("");

    nav.setAttribute("aria-label", "主导航");
    nav.innerHTML = `
      <div class="nav-inner">
        <a class="brand" href="index.html">⬢ GPU-Database</a>
        <button type="button" class="nav-toggle" aria-label="展开导航菜单" aria-expanded="false" aria-controls="nav-links">
          <span></span><span></span><span></span>
        </button>
        <div class="nav-links" id="nav-links">
          ${items}
          <a class="nav-gh" href="https://github.com/iosmers/GPU-Database" target="_blank" rel="noopener">${GH_ICON}GitHub</a>
        </div>
      </div>`;

    const toggle = nav.querySelector(".nav-toggle");
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });

    const groups = [...nav.querySelectorAll(".nav-group")];
    const closeAll = except => groups.forEach(g => {
      if (g === except) return;
      g.classList.remove("open");
      g.querySelector(".nav-trigger").setAttribute("aria-expanded", "false");
    });
    groups.forEach(g => {
      const btn = g.querySelector(".nav-trigger");
      btn.addEventListener("click", e => {
        e.stopPropagation();
        const open = !g.classList.contains("open");
        closeAll(g);
        g.classList.toggle("open", open);
        btn.setAttribute("aria-expanded", String(open));
      });
    });
    document.addEventListener("click", e => { if (!nav.contains(e.target)) closeAll(); });
    document.addEventListener("keydown", e => {
      if (e.key === "Escape") {
        closeAll();
        nav.classList.remove("open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  // 页脚站点地图：所有页面统一追加
  function renderFooterMap() {
    const foot = document.querySelector("footer.site-foot");
    if (!foot || foot.querySelector(".foot-map")) return;
    const cols = [
      { title: "总览与工具", links: NAV.filter(n => !n.items) },
      ...NAV.filter(n => n.items).map(n => ({ title: n.label, links: n.items })),
    ];
    const map = document.createElement("div");
    map.className = "foot-map";
    map.innerHTML = cols.map(c => `
      <div class="foot-col">
        <div class="foot-title">${c.title}</div>
        ${c.links.map(l => `<a href="${l.href}">${l.label}</a>`).join("")}
      </div>`).join("");
    foot.insertBefore(map, foot.firstChild);
  }

  // 返回顶部按钮
  function renderBackTop() {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "back-top";
    btn.setAttribute("aria-label", "返回顶部");
    btn.textContent = "↑";
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    document.body.appendChild(btn);
    const onScroll = () => btn.classList.toggle("show", window.scrollY > 640);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();
  }

  const nav = document.getElementById("topnav");
  if (nav) renderNav(nav);

  const onReady = () => { renderFooterMap(); renderBackTop(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", onReady);
  else onReady();

  window.SITE_NAV = NAV;
})();
