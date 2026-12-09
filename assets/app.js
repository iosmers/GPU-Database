// 共享渲染逻辑
// 每个页面通过 window.PAGE_CONFIG 声明自己要展示的内容

const COLS = [
  { key: "name",    label: "型号",          type: "name" },
  { key: "arch",    label: "架构",          type: "arch" },
  { key: "release", label: "发布",          type: "str",  get: g => g.release },
  { key: "form",    label: "形态",          type: "str",  get: g => g.form, dim: true },
  { key: "fp64",    label: "FP64",          type: "num",  unit: "TF",   get: g => g.compute.fp64 },
  { key: "fp32",    label: "FP32",          type: "num",  unit: "TF",   get: g => g.compute.fp32 },
  { key: "tf32",    label: "TF32",          type: "num",  unit: "TF",   get: g => g.compute.tf32 },
  { key: "bf16",    label: "BF16/FP16",     type: "num",  unit: "TF",   get: g => g.compute.bf16 ?? g.compute.fp16 },
  { key: "fp8",     label: "FP8",           type: "num",  unit: "TF",   get: g => g.compute.fp8 },
  { key: "fp4",     label: "FP4",           type: "num",  unit: "TF",   get: g => g.compute.fp4 },
  { key: "int8",    label: "INT8",          type: "num",  unit: "TOPS", get: g => g.compute.int8 },
  { key: "memsize", label: "显存",          type: "num",  unit: "GB",   get: g => g.mem.size },
  { key: "memtype", label: "显存类型",      type: "str",  get: g => g.mem.type, dim: true },
  { key: "membw",   label: "显存带宽",      type: "num",  unit: "GB/s", get: g => g.mem.bw },
  { key: "nvlink",  label: "NVLink",        type: "num",  unit: "GB/s", get: g => g.ic.nvlink },
  { key: "pcie",    label: "PCIe",          type: "str",  get: g => g.ic.pcie, dim: true },
  { key: "tdp",     label: "功耗",          type: "num",  unit: "W",    get: g => g.tdp, noBest: true },
];

const state = {
  search: "",
  archFilter: new Set(),
  catFilter: new Set(),
  chinaOnly: false,
  sortKey: null,
  sortDir: -1,
  compare: new Set(),
};

function fmtNum(v) {
  if (v == null) return "-";
  if (v >= 10000) return (v / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " P";
  return v.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
}

function archTag(g) {
  const a = ARCHS[g.arch];
  return `<span class="tag arch-${g.arch}">${a.name}</span>`;
}

function extraTags(g) {
  let t = "";
  if (g.china) t += ` <span class="tag china">中国特供</span>`;
  if (g.future) t += ` <span class="tag future">未上市</span>`;
  return t;
}

function getFiltered() {
  const cfg = window.PAGE_CONFIG || {};
  let list = GPUS.slice();
  if (cfg.archs) list = list.filter(g => cfg.archs.includes(g.arch));
  if (cfg.cats) list = list.filter(g => cfg.cats.includes(g.cat));
  if (cfg.china != null) list = list.filter(g => g.china === cfg.china);

  if (state.archFilter.size) list = list.filter(g => state.archFilter.has(g.arch));
  if (state.catFilter.size) list = list.filter(g => state.catFilter.has(g.cat));
  if (state.chinaOnly) list = list.filter(g => g.china);
  if (state.search) {
    const q = state.search.toLowerCase();
    list = list.filter(g =>
      g.name.toLowerCase().includes(q) ||
      ARCHS[g.arch].name.toLowerCase().includes(q) ||
      (g.mem.type || "").toLowerCase().includes(q) ||
      (g.note || "").toLowerCase().includes(q)
    );
  }
  if (state.sortKey) {
    const col = COLS.find(c => c.key === state.sortKey);
    list.sort((a, b) => {
      let va = col.get ? col.get(a) : a[col.key];
      let vb = col.get ? col.get(b) : b[col.key];
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === "string") return va.localeCompare(vb) * state.sortDir;
      return (va - vb) * state.sortDir;
    });
  } else {
    list.sort((a, b) => (ARCHS[a.arch].year - ARCHS[b.arch].year) || a.release.localeCompare(b.release));
  }
  return list;
}

function renderTable() {
  const el = document.getElementById("gpu-table-body");
  if (!el) return;
  const list = getFiltered();
  const cfg = window.PAGE_CONFIG || {};
  const cols = COLS.filter(c => !(cfg.hideCols || []).includes(c.key));

  // 列最大值 (用于高亮)
  const maxes = {};
  for (const c of cols) {
    if (c.type !== "num") continue;
    maxes[c.key] = Math.max(...list.map(g => c.get(g) ?? -Infinity));
  }

  el.innerHTML = list.map(g => {
    const cells = cols.map(c => {
      if (c.type === "name") {
        const checked = state.compare.has(g.id) ? "checked" : "";
        return `<td class="name"><label style="cursor:pointer"><input type="checkbox" class="cmp-check" data-id="${g.id}" ${checked}> ${g.name}</label>${extraTags(g)}</td>`;
      }
      if (c.type === "arch") return `<td>${archTag(g)}</td>`;
      const v = c.get(g);
      if (c.type === "str") return `<td class="${c.dim ? "dim" : ""}">${v ?? "-"}</td>`;
      const isMax = !c.noBest && v != null && v === maxes[c.key] && list.length > 1;
      // 比例数据条: 开方缩放，避免跨数量级时小值完全不可见
      const p = v != null && maxes[c.key] > 0 ? Math.round(Math.sqrt(v / maxes[c.key]) * 88) : 0;
      return `<td class="num ${isMax ? "best" : v == null ? "dim" : ""}" style="--p:${p}%">${fmtNum(v)}</td>`;
    }).join("");
    return `<tr title="${(g.note || "").replace(/"/g, "&quot;")}">${cells}</tr>`;
  }).join("");

  const cnt = document.getElementById("row-count");
  if (cnt) cnt.textContent = `${list.length} 款`;

  el.querySelectorAll(".cmp-check").forEach(cb => {
    cb.addEventListener("change", () => {
      if (cb.checked) state.compare.add(cb.dataset.id);
      else state.compare.delete(cb.dataset.id);
      renderCompareBar();
    });
  });
}

function renderTableHead() {
  const el = document.getElementById("gpu-table-head");
  if (!el) return;
  const cfg = window.PAGE_CONFIG || {};
  const cols = COLS.filter(c => !(cfg.hideCols || []).includes(c.key));
  el.innerHTML = "<tr>" + cols.map(c => {
    const sorted = state.sortKey === c.key;
    const arrow = sorted ? `<span class="arrow">${state.sortDir === 1 ? "▲" : "▼"}</span>` : "";
    const unit = c.unit ? `<br><span class="unit">${c.unit}</span>` : "";
    return `<th class="${sorted ? "sorted" : ""}" data-key="${c.key}">${c.label}${arrow}${unit}</th>`;
  }).join("") + "</tr>";

  el.querySelectorAll("th").forEach(th => {
    th.addEventListener("click", () => {
      const k = th.dataset.key;
      if (state.sortKey === k) {
        if (state.sortDir === -1) state.sortDir = 1;
        else { state.sortKey = null; state.sortDir = -1; }
      } else { state.sortKey = k; state.sortDir = -1; }
      renderTableHead();
      renderTable();
    });
  });
}

// ---------- 筛选工具条 ----------
function initToolbar() {
  const search = document.getElementById("search-box");
  if (search) search.addEventListener("input", () => { state.search = search.value.trim(); renderTable(); });

  document.querySelectorAll(".chip[data-arch]").forEach(chip => {
    chip.addEventListener("click", () => {
      const a = chip.dataset.arch;
      state.archFilter.has(a) ? state.archFilter.delete(a) : state.archFilter.add(a);
      chip.classList.toggle("on");
      renderTable();
    });
  });
  document.querySelectorAll(".chip[data-cat]").forEach(chip => {
    chip.addEventListener("click", () => {
      const c = chip.dataset.cat;
      state.catFilter.has(c) ? state.catFilter.delete(c) : state.catFilter.add(c);
      chip.classList.toggle("on");
      renderTable();
    });
  });
  const chinaChip = document.getElementById("chip-china");
  if (chinaChip) chinaChip.addEventListener("click", () => {
    state.chinaOnly = !state.chinaOnly;
    chinaChip.classList.toggle("on");
    renderTable();
  });
}

// ---------- 对比 ----------
function renderCompareBar() {
  const bar = document.getElementById("cmp-bar");
  if (!bar) return;
  const picked = [...state.compare].map(id => GPUS.find(g => g.id === id)).filter(Boolean);
  bar.classList.toggle("show", picked.length > 0);
  bar.querySelector(".picked").innerHTML = picked.map(g =>
    `<span data-id="${g.id}" title="点击移除">${g.name} ✕</span>`
  ).join("");
  bar.querySelector(".btn").disabled = picked.length < 2;
  bar.querySelectorAll(".picked span").forEach(s => {
    s.addEventListener("click", () => {
      state.compare.delete(s.dataset.id);
      renderCompareBar();
      renderTable();
    });
  });
}

const CMP_ROWS = [
  { label: "架构", get: g => ARCHS[g.arch].name },
  { label: "发布时间", get: g => g.release },
  { label: "制程", get: g => g.process },
  { label: "形态", get: g => g.form },
  { label: "FP64 (TFLOPS)", get: g => fmtNum(g.compute.fp64), num: g => g.compute.fp64 },
  { label: "FP32 (TFLOPS)", get: g => fmtNum(g.compute.fp32), num: g => g.compute.fp32 },
  { label: "TF32 (TFLOPS)", get: g => fmtNum(g.compute.tf32), num: g => g.compute.tf32 },
  { label: "BF16/FP16 (TFLOPS)", get: g => fmtNum(g.compute.bf16 ?? g.compute.fp16), num: g => g.compute.bf16 ?? g.compute.fp16 },
  { label: "FP8 (TFLOPS)", get: g => fmtNum(g.compute.fp8), num: g => g.compute.fp8 },
  { label: "FP4 (TFLOPS)", get: g => fmtNum(g.compute.fp4), num: g => g.compute.fp4 },
  { label: "INT8 (TOPS)", get: g => fmtNum(g.compute.int8), num: g => g.compute.int8 },
  { label: "显存容量 (GB)", get: g => fmtNum(g.mem.size), num: g => g.mem.size },
  { label: "显存类型", get: g => g.mem.type },
  { label: "显存带宽 (GB/s)", get: g => fmtNum(g.mem.bw), num: g => g.mem.bw },
  { label: "NVLink (GB/s)", get: g => g.ic.nvlink ? `${fmtNum(g.ic.nvlink)}` : "-", num: g => g.ic.nvlink },
  { label: "NVLink 代际", get: g => g.ic.nvlinkGen ?? "-" },
  { label: "PCIe", get: g => g.ic.pcie ?? "-" },
  { label: "功耗 (W)", get: g => fmtNum(g.tdp), num: g => g.tdp, lowerBetter: true },
  { label: "说明", get: g => `<div style="max-width:220px;white-space:normal;font-size:12px;color:var(--text-dim)">${g.note || ""}</div>` },
];

function showCompare() {
  const picked = [...state.compare].map(id => GPUS.find(g => g.id === id)).filter(Boolean);
  if (picked.length < 2) return;
  const mask = document.getElementById("cmp-modal");
  const table = mask.querySelector("table");
  table.innerHTML =
    `<thead><tr><th>参数</th>${picked.map(g => `<th>${g.name}</th>`).join("")}</tr></thead>` +
    `<tbody>` + CMP_ROWS.map(r => {
      let best = null;
      if (r.num) {
        const vals = picked.map(g => r.num(g)).filter(v => v != null);
        if (vals.length > 0) best = r.lowerBetter ? Math.min(...vals) : Math.max(...vals);
      }
      return `<tr><td>${r.label}</td>${picked.map(g => {
        const isBest = r.num && r.num(g) != null && r.num(g) === best;
        return `<td class="${isBest ? "best" : ""}">${r.get(g)}</td>`;
      }).join("")}</tr>`;
    }).join("") + `</tbody>`;
  mask.classList.add("show");
}

// ---------- 卡片视图 ----------
function renderCards(containerId, filterFn) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = GPUS.filter(filterFn);
  el.innerHTML = list.map((g, i) => `
    <div class="gpu-card" data-arch="${g.arch}" style="animation-delay:${Math.min(i * 60, 480)}ms">
      <h3>${g.name} ${archTag(g)}${extraTags(g)}</h3>
      <div class="meta"><span>${g.release}</span><span>${g.process}</span><span>${g.form}</span></div>
      <div class="spec-rows">
        <div><span class="k">BF16/FP16</span><span class="v">${fmtNum(g.compute.bf16 ?? g.compute.fp16)} TF</span></div>
        <div><span class="k">FP8</span><span class="v">${fmtNum(g.compute.fp8)} TF</span></div>
        <div><span class="k">FP4</span><span class="v">${fmtNum(g.compute.fp4)} TF</span></div>
        <div><span class="k">INT8</span><span class="v">${fmtNum(g.compute.int8)} TOPS</span></div>
        <div><span class="k">显存</span><span class="v">${g.mem.size} GB ${g.mem.type}</span></div>
        <div><span class="k">带宽</span><span class="v">${fmtNum(g.mem.bw)} GB/s</span></div>
        <div><span class="k">NVLink</span><span class="v">${g.ic.nvlink ? fmtNum(g.ic.nvlink) + " GB/s" : "-"}</span></div>
        <div><span class="k">功耗</span><span class="v">${g.tdp != null ? g.tdp + " W" : "-"}</span></div>
      </div>
      <div class="note">${g.note || ""}</div>
    </div>
  `).join("");
}

// ---------- 系统卡片 ----------
function renderSystems(containerId, filterFn) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = SYSTEMS.filter(filterFn || (() => true));
  el.innerHTML = list.map((s, i) => `
    <div class="gpu-card" data-arch="${s.arch}" style="animation-delay:${Math.min(i * 60, 480)}ms">
      <h3>${s.name} <span class="tag arch-${s.arch}">${ARCHS[s.arch].name}</span></h3>
      <div class="meta"><span>${s.release}</span><span>${s.form}</span></div>
      <div class="spec-rows">
        <div><span class="k">GPU</span><span class="v">${s.gpus}</span></div>
        <div><span class="k">CPU</span><span class="v" style="font-size:12px">${s.cpu}</span></div>
        <div><span class="k">总显存</span><span class="v">${s.totalMem}</span></div>
        <div><span class="k">聚合带宽</span><span class="v">${s.memBw}</span></div>
        <div><span class="k">BF16 训练</span><span class="v">${s.compute.bf16 != null ? s.compute.bf16 + " PF" : "-"}</span></div>
        <div><span class="k">FP8 训练</span><span class="v">${s.compute.fp8 != null ? s.compute.fp8 + " PF" : "-"}</span></div>
        <div><span class="k">FP4 推理</span><span class="v">${s.compute.fp4 != null ? s.compute.fp4 + " PF" : "-"}</span></div>
        <div><span class="k">功耗</span><span class="v">${s.power}</span></div>
        <div style="grid-column:1/-1"><span class="k">NVLink 域</span><span class="v" style="font-size:12px">${s.nvlinkDomain}</span></div>
        <div style="grid-column:1/-1"><span class="k">网络</span><span class="v" style="font-size:12px">${s.network}</span></div>
      </div>
      <div class="note">${s.note || ""}</div>
    </div>
  `).join("");
}

// ---------- 初始化 ----------
document.addEventListener("DOMContentLoaded", () => {
  renderTableHead();
  renderTable();
  initToolbar();
  renderCompareBar();

  const hs = document.getElementById("hero-stats");
  if (hs) {
    const stats = [
      [GPUS.length, "款 GPU"],
      [new Set(GPUS.map(g => g.arch)).size, "代架构"],
      [SYSTEMS.length, "套整机 / 超节点"],
      [GPUS.filter(g => g.china).length, "款中国特供"],
    ];
    hs.innerHTML = stats.map(([n, l]) =>
      `<div class="stat"><div class="num">${n}</div><div class="lbl">${l}</div></div>`
    ).join("");
  }
  document.querySelectorAll(".cat-card").forEach((c, i) => {
    c.style.animationDelay = Math.min(i * 60, 480) + "ms";
  });

  const cmpBtn = document.querySelector("#cmp-bar .btn");
  if (cmpBtn) cmpBtn.addEventListener("click", showCompare);
  const clearBtn = document.querySelector("#cmp-bar .btn.ghost");
  if (clearBtn) clearBtn.addEventListener("click", () => {
    state.compare.clear();
    renderCompareBar();
    renderTable();
  });
  const modal = document.getElementById("cmp-modal");
  if (modal) {
    modal.addEventListener("click", e => { if (e.target === modal) modal.classList.remove("show"); });
    modal.querySelector(".close").addEventListener("click", () => modal.classList.remove("show"));
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && modal.classList.contains("show")) modal.classList.remove("show");
    });
  }

  if (window.PAGE_INIT) window.PAGE_INIT();
});
