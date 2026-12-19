// 共享渲染逻辑与多厂商交互引擎 (零外部依赖)
// 每个页面通过 window.PAGE_CONFIG 声明默认筛选与列配置

const COLS = [
  { key: "name",    label: "型号",          type: "name" },
  { key: "vendor",  label: "厂商",          type: "vendor" },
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
  { key: "nvlink",  label: "卡间互联",      type: "num",  unit: "GB/s", get: g => g.ic.nvlink, tip: g => g.ic.nvlinkGen },
  { key: "pcie",    label: "PCIe/总线",     type: "str",  get: g => g.ic.pcie, dim: true },
  { key: "tdp",     label: "功耗",          type: "num",  unit: "W",    get: g => g.tdp, noBest: true },
];

const SYS_COLS = [
  { key: "name",       label: "系统 / 超节点", type: "sysname" },
  { key: "vendor",     label: "厂商",          type: "vendor" },
  { key: "release",    label: "发布",          type: "str", get: s => s.release },
  { key: "chips",      label: "互联域卡数",    type: "num", unit: "颗",   get: s => s.metrics ? s.metrics.chips : null },
  { key: "bf16",       label: "BF16 稠密",     type: "num", unit: "PF",   get: s => s.compute.bf16 },
  { key: "fp8",        label: "FP8 稠密",      type: "num", unit: "PF",   get: s => s.compute.fp8 },
  { key: "fp4",        label: "FP4 稠密",      type: "num", unit: "PF",   get: s => s.compute.fp4 },
  { key: "hbmTB",      label: "总显存",        type: "num", unit: "TB",   get: s => s.metrics ? s.metrics.hbmTB : null },
  { key: "memBwTBs",   label: "聚合显存带宽",  type: "num", unit: "TB/s", get: s => s.metrics ? s.metrics.memBwTBs : null },
  { key: "scaleUpTBs", label: "超节点互联带宽",type: "num", unit: "TB/s", get: s => s.metrics ? s.metrics.scaleUpTBs : null },
  { key: "racks",      label: "机柜数",        type: "num", unit: "柜",   get: s => s.metrics ? s.metrics.racks : null, noBest: true },
  { key: "power",      label: "功耗",          type: "str", get: s => s.power, dim: true },
];

const state = {
  search: "",
  vgroupFilter: new Set(),
  vendorFilter: new Set(),
  archFilter: new Set(),
  catFilter: new Set(),
  chinaOnly: false,
  domesticOnly: false,
  intlOnly: false,
  sortKey: null,
  sortDir: -1,
  compare: new Set(),

  // 系统表状态
  sysSearch: "",
  sysVgroup: "all",
  sysSuperOnly: false,
  sysSortKey: null,
  sysSortDir: -1,
  sysCompare: new Set(),
};

function getVGroup(vendorKey) {
  return (VENDORS[vendorKey] && VENDORS[vendorKey].group) || "nvidia";
}

function fmtNum(v) {
  if (v == null) return "-";
  if (v >= 10000) return (v / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " P";
  return v.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
}

function fmtSysPF(v) {
  if (v == null) return "-";
  if (v >= 1000) return (v / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " EF";
  return v.toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " PF";
}

function fmtSysNum(v, unit) {
  if (v == null) return "-";
  if (unit === "PF" && v >= 1000) return (v / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " EF";
  if ((unit === "TB/s" || unit === "TB") && v >= 1000) {
    const pUnit = unit === "TB/s" ? " PB/s" : " PB";
    return (v / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + pUnit;
  }
  return v.toLocaleString("zh-CN", { maximumFractionDigits: 1 });
}

function vendorTag(vendorKey) {
  const v = VENDORS[vendorKey];
  if (!v) return "";
  return `<span class="tag vendor-${v.group}">${v.short}</span>`;
}

function archTag(g) {
  const a = ARCHS[g.arch];
  return `<span class="tag arch-${g.arch}">${a ? a.name : g.arch}</span>`;
}

function extraTags(g) {
  let t = "";
  if (g.china) t += ` <span class="tag china">中国特供</span>`;
  if (g.future) t += ` <span class="tag future">路线图</span>`;
  return t;
}

function sysExtraTags(s) {
  let t = "";
  if (s.supernode) t += ` <span class="tag supernode">超节点</span>`;
  if (s.id === "atlas-960e-npo") t += ` <span class="tag npo">NPO 光引擎</span>`;
  if (s.future) t += ` <span class="tag future">路线图</span>`;
  return t;
}

function getFiltered() {
  const cfg = window.PAGE_CONFIG || {};
  let list = GPUS.slice();
  if (cfg.vendors) list = list.filter(g => cfg.vendors.includes(g.vendor));
  if (cfg.vgroups) list = list.filter(g => cfg.vgroups.includes(getVGroup(g.vendor)));
  if (cfg.archs) list = list.filter(g => cfg.archs.includes(g.arch));
  if (cfg.cats) list = list.filter(g => cfg.cats.includes(g.cat));
  if (cfg.china != null) list = list.filter(g => g.china === cfg.china);

  if (state.vgroupFilter.size) list = list.filter(g => state.vgroupFilter.has(getVGroup(g.vendor)));
  if (state.vendorFilter.size) list = list.filter(g => state.vendorFilter.has(g.vendor));
  if (state.archFilter.size) list = list.filter(g => state.archFilter.has(g.arch));
  if (state.catFilter.size) list = list.filter(g => state.catFilter.has(g.cat));
  if (state.chinaOnly) list = list.filter(g => g.china);
  if (state.domesticOnly) list = list.filter(g => VENDORS[g.vendor] && VENDORS[g.vendor].origin === "cn");
  if (state.intlOnly) list = list.filter(g => VENDORS[g.vendor] && VENDORS[g.vendor].origin === "intl");

  if (state.search) {
    const q = state.search.toLowerCase();
    list = list.filter(g =>
      g.name.toLowerCase().includes(q) ||
      (VENDORS[g.vendor] && VENDORS[g.vendor].name.toLowerCase().includes(q)) ||
      (ARCHS[g.arch] && ARCHS[g.arch].name.toLowerCase().includes(q)) ||
      (g.mem.type || "").toLowerCase().includes(q) ||
      (g.ic.nvlinkGen || "").toLowerCase().includes(q) ||
      (g.process || "").toLowerCase().includes(q) ||
      (g.note || "").toLowerCase().includes(q)
    );
  }
  if (state.sortKey) {
    const col = COLS.find(c => c.key === state.sortKey);
    list.sort((a, b) => {
      let va = col.get ? col.get(a) : (col.key === "vendor" ? VENDORS[a.vendor].name : a[col.key]);
      let vb = col.get ? col.get(b) : (col.key === "vendor" ? VENDORS[b.vendor].name : b[col.key]);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === "string") return va.localeCompare(vb, "zh-CN") * state.sortDir;
      return (va - vb) * state.sortDir;
    });
  } else {
    const groupOrder = { huawei: 0, nvidia: 1, intl: 2, domestic: 3 };
    if (cfg.sortByVendorFirst) {
      list.sort((a, b) =>
        (groupOrder[getVGroup(a.vendor)] - groupOrder[getVGroup(b.vendor)]) ||
        (ARCHS[a.arch].year - ARCHS[b.arch].year) ||
        a.release.localeCompare(b.release)
      );
    } else {
      list.sort((a, b) => (ARCHS[a.arch].year - ARCHS[b.arch].year) || a.release.localeCompare(b.release));
    }
  }
  return list;
}

function renderTable() {
  const el = document.getElementById("gpu-table-body");
  if (!el) return;
  const list = getFiltered();
  const cfg = window.PAGE_CONFIG || {};
  const cols = COLS.filter(c => !(cfg.hideCols || []).includes(c.key));

  const maxes = {};
  for (const c of cols) {
    if (c.type !== "num") continue;
    maxes[c.key] = Math.max(...list.map(g => c.get(g) ?? -Infinity));
  }

  el.innerHTML = list.map(g => {
    const vg = getVGroup(g.vendor);
    const cells = cols.map(c => {
      if (c.type === "name") {
        const checked = state.compare.has(g.id) ? "checked" : "";
        return `<td class="name"><label style="cursor:pointer"><input type="checkbox" class="cmp-check" data-id="${g.id}" ${checked}> ${g.name}</label>${extraTags(g)}</td>`;
      }
      if (c.type === "vendor") return `<td class="left">${vendorTag(g.vendor)}</td>`;
      if (c.type === "arch") return `<td class="left">${archTag(g)}</td>`;
      const v = c.get(g);
      if (c.type === "str") return `<td class="${c.dim ? "dim" : ""}">${v ?? "-"}</td>`;
      const isMax = !c.noBest && v != null && v === maxes[c.key] && list.length > 1;
      const p = v != null && maxes[c.key] > 0 ? Math.round(Math.sqrt(v / maxes[c.key]) * 88) : 0;
      const tipAttr = c.tip && c.tip(g) ? ` title="${String(c.tip(g)).replace(/"/g, "&quot;")}"` : "";
      return `<td class="num ${isMax ? "best" : v == null ? "dim" : ""}" style="--p:${p}%"${tipAttr}>${fmtNum(v)}</td>`;
    }).join("");
    return `<tr data-vgroup="${vg}" title="${(g.note || "").replace(/"/g, "&quot;")}">${cells}</tr>`;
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
    const leftCls = (c.type === "vendor" || c.type === "arch" || c.type === "name") ? " left" : "";
    return `<th class="${sorted ? "sorted" : ""}${leftCls}" data-key="${c.key}">${c.label}${arrow}${unit}</th>`;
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

  document.querySelectorAll(".chip[data-vgroup]").forEach(chip => {
    chip.addEventListener("click", () => {
      const g = chip.dataset.vgroup;
      state.vgroupFilter.has(g) ? state.vgroupFilter.delete(g) : state.vgroupFilter.add(g);
      chip.classList.toggle("on");
      renderTable();
    });
  });
  document.querySelectorAll(".chip[data-vendor]").forEach(chip => {
    chip.addEventListener("click", () => {
      const v = chip.dataset.vendor;
      state.vendorFilter.has(v) ? state.vendorFilter.delete(v) : state.vendorFilter.add(v);
      chip.classList.toggle("on");
      renderTable();
    });
  });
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
  const domChip = document.getElementById("chip-domestic");
  if (domChip) domChip.addEventListener("click", () => {
    state.domesticOnly = !state.domesticOnly;
    if (state.domesticOnly && state.intlOnly) {
      state.intlOnly = false;
      const ic = document.getElementById("chip-intl-only");
      if (ic) ic.classList.remove("on");
    }
    domChip.classList.toggle("on");
    renderTable();
  });
  const intlChip = document.getElementById("chip-intl-only");
  if (intlChip) intlChip.addEventListener("click", () => {
    state.intlOnly = !state.intlOnly;
    if (state.intlOnly && state.domesticOnly) {
      state.domesticOnly = false;
      if (domChip) domChip.classList.remove("on");
    }
    intlChip.classList.toggle("on");
    renderTable();
  });

  // 快捷预设对比按钮 (单卡 & 超节点)
  document.querySelectorAll(".preset-btn[data-ids]").forEach(btn => {
    btn.addEventListener("click", () => {
      const ids = btn.dataset.ids.split(",").map(s => s.trim()).filter(Boolean);
      if (btn.dataset.kind === "system") {
        state.sysCompare = new Set(ids);
        renderSysCompareBar();
        renderSystemTable();
        showSystemCompare();
      } else {
        state.compare = new Set(ids);
        renderCompareBar();
        renderTable();
        showCompare();
      }
    });
  });
}

// ---------- 单卡横向对比 ----------
function renderCompareBar() {
  const bar = document.getElementById("cmp-bar");
  if (!bar) return;
  const picked = [...state.compare].map(id => GPUS.find(g => g.id === id)).filter(Boolean);
  bar.classList.toggle("show", picked.length > 0);
  bar.querySelector(".picked").innerHTML = picked.map(g => {
    const vg = getVGroup(g.vendor);
    const cls = vg === "huawei" ? "hw" : vg === "domestic" ? "dom" : vg === "intl" ? "intl" : "";
    return `<span class="${cls}" data-id="${g.id}" title="点击移除">${g.name} ✕</span>`;
  }).join("");
  bar.querySelector(".btn").disabled = picked.length < 2;
  bar.querySelectorAll(".picked span").forEach(s => {
    s.addEventListener("click", () => {
      state.compare.delete(s.dataset.id);
      renderCompareBar();
      renderTable();
    });
  });
}

function calcIntensity(g) {
  const bf = g.compute.bf16 ?? g.compute.fp16;
  if (!bf || !g.mem.bw) return null;
  return (bf * 1000) / g.mem.bw;
}

function calcEff(g) {
  const bf = g.compute.bf16 ?? g.compute.fp16;
  if (!bf || !g.tdp) return null;
  return bf / g.tdp;
}

const CMP_ROWS = [
  { label: "厂商", get: g => vendorTag(g.vendor) },
  { label: "架构", get: g => ARCHS[g.arch].name },
  { label: "发布时间", get: g => g.release },
  { label: "制程 / 微架构", get: g => g.process },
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
  { label: "卡间互联 (GB/s)", get: g => g.ic.nvlink ? fmtNum(g.ic.nvlink) : "-", num: g => g.ic.nvlink },
  { label: "互联协议", get: g => g.ic.nvlinkGen ?? "-" },
  { label: "主机总线 / PCIe", get: g => g.ic.pcie ?? "-" },
  { label: "功耗 (W)", get: g => fmtNum(g.tdp), num: g => g.tdp, lowerBetter: true },
  { label: "算存比 BF16 (OP/B)", get: g => { const v = calcIntensity(g); return v ? v.toFixed(0) : "-"; }, num: g => calcIntensity(g) },
  { label: "能效比 BF16 (TF/W)", get: g => { const v = calcEff(g); return v ? v.toFixed(2) : "-"; }, num: g => calcEff(g) },
  { label: "说明", get: g => `<div style="max-width:220px;white-space:normal;font-size:12px;color:var(--text-dim);text-align:left">${g.note || ""}</div>` },
];

function showCompare() {
  const picked = [...state.compare].map(id => GPUS.find(g => g.id === id)).filter(Boolean);
  if (picked.length < 2) return;
  const mask = document.getElementById("cmp-modal");
  if (!mask) return;
  const titleEl = mask.querySelector("h2");
  if (titleEl) titleEl.innerHTML = `AI 芯片横向对比 <span style="font-size:12px;color:var(--text-dim);font-weight:400">绿色 = 该行最优 · 算力均为 Dense 稠密值</span>`;
  const table = mask.querySelector("table");
  table.innerHTML =
    `<thead><tr><th>参数</th>${picked.map(g => {
      const vg = getVGroup(g.vendor);
      const cls = vg === "huawei" ? "th-hw" : vg === "domestic" ? "th-dom" : vg === "intl" ? "th-intl" : "";
      return `<th class="${cls}">${g.name}</th>`;
    }).join("")}</tr></thead>` +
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

// ---------- 超节点 / 系统横向对比 ----------
function getFilteredSystems() {
  const cfg = window.PAGE_CONFIG || {};
  let list = SYSTEMS.slice();
  if (cfg.sysVendors) list = list.filter(s => cfg.sysVendors.includes(s.vendor));
  if (state.sysVgroup && state.sysVgroup !== "all") {
    list = list.filter(s => getVGroup(s.vendor) === state.sysVgroup);
  }
  if (state.sysSuperOnly) list = list.filter(s => s.supernode);
  if (state.sysSearch) {
    const q = state.sysSearch.toLowerCase();
    list = list.filter(s =>
      s.name.toLowerCase().includes(q) ||
      VENDORS[s.vendor].name.toLowerCase().includes(q) ||
      s.gpus.toLowerCase().includes(q) ||
      s.nvlinkDomain.toLowerCase().includes(q) ||
      s.note.toLowerCase().includes(q)
    );
  }
  if (state.sysSortKey) {
    const col = SYS_COLS.find(c => c.key === state.sysSortKey);
    list.sort((a, b) => {
      let va = col.get ? col.get(a) : (col.key === "vendor" ? VENDORS[a.vendor].name : a[col.key]);
      let vb = col.get ? col.get(b) : (col.key === "vendor" ? VENDORS[b.vendor].name : b[col.key]);
      if (va == null) return 1;
      if (vb == null) return -1;
      if (typeof va === "string") return va.localeCompare(vb, "zh-CN") * state.sysSortDir;
      return (va - vb) * state.sysSortDir;
    });
  }
  return list;
}

function renderSystemTableHead() {
  const el = document.getElementById("sys-table-head");
  if (!el) return;
  el.innerHTML = "<tr>" + SYS_COLS.map(c => {
    const sorted = state.sysSortKey === c.key;
    const arrow = sorted ? `<span class="arrow">${state.sysSortDir === 1 ? "▲" : "▼"}</span>` : "";
    const unit = c.unit ? `<br><span class="unit">${c.unit}</span>` : "";
    const leftCls = (c.type === "sysname" || c.type === "vendor") ? " left" : "";
    return `<th class="${sorted ? "sorted" : ""}${leftCls}" data-syskey="${c.key}">${c.label}${arrow}${unit}</th>`;
  }).join("") + "</tr>";

  el.querySelectorAll("th").forEach(th => {
    th.addEventListener("click", () => {
      const k = th.dataset.syskey;
      if (state.sysSortKey === k) {
        if (state.sysSortDir === -1) state.sysSortDir = 1;
        else { state.sysSortKey = null; state.sysSortDir = -1; }
      } else { state.sysSortKey = k; state.sysSortDir = -1; }
      renderSystemTableHead();
      renderSystemTable();
    });
  });
}

function renderSystemTable() {
  const el = document.getElementById("sys-table-body");
  if (!el) return;
  const list = getFilteredSystems();
  const maxes = {};
  for (const c of SYS_COLS) {
    if (c.type !== "num") continue;
    maxes[c.key] = Math.max(...list.map(s => c.get(s) ?? -Infinity));
  }

  el.innerHTML = list.map(s => {
    const vg = getVGroup(s.vendor);
    const cells = SYS_COLS.map(c => {
      if (c.type === "sysname") {
        const checked = state.sysCompare.has(s.id) ? "checked" : "";
        return `<td class="name"><label style="cursor:pointer"><input type="checkbox" class="sys-cmp-check" data-id="${s.id}" ${checked}> ${s.name}</label>${sysExtraTags(s)}</td>`;
      }
      if (c.type === "vendor") return `<td class="left">${vendorTag(s.vendor)}</td>`;
      const v = c.get(s);
      if (c.type === "str") return `<td class="${c.dim ? "dim" : ""}">${v ?? "-"}</td>`;
      const isMax = !c.noBest && v != null && v === maxes[c.key] && list.length > 1;
      const p = v != null && maxes[c.key] > 0 ? Math.round(Math.sqrt(v / maxes[c.key]) * 88) : 0;
      return `<td class="num ${isMax ? "best" : v == null ? "dim" : ""}" style="--p:${p}%">${fmtSysNum(v, c.unit)}</td>`;
    }).join("");
    return `<tr data-vgroup="${vg}" title="${(s.note || "").replace(/"/g, "&quot;")}">${cells}</tr>`;
  }).join("");

  const cnt = document.getElementById("sys-row-count");
  if (cnt) cnt.textContent = `${list.length} 套`;

  el.querySelectorAll(".sys-cmp-check").forEach(cb => {
    cb.addEventListener("change", () => {
      if (cb.checked) state.sysCompare.add(cb.dataset.id);
      else state.sysCompare.delete(cb.dataset.id);
      renderSysCompareBar();
    });
  });
}

function renderSysCompareBar() {
  const bar = document.getElementById("sys-cmp-bar");
  if (!bar) return;
  const picked = [...state.sysCompare].map(id => SYSTEMS.find(s => s.id === id)).filter(Boolean);
  bar.classList.toggle("show", picked.length > 0);
  bar.querySelector(".picked").innerHTML = picked.map(s => {
    const vg = getVGroup(s.vendor);
    const cls = vg === "huawei" ? "hw" : vg === "domestic" ? "dom" : vg === "intl" ? "intl" : "";
    return `<span class="${cls}" data-id="${s.id}" title="点击移除">${s.name} ✕</span>`;
  }).join("");
  bar.querySelector(".btn").disabled = picked.length < 2;
  bar.querySelectorAll(".picked span").forEach(sp => {
    sp.addEventListener("click", () => {
      state.sysCompare.delete(sp.dataset.id);
      renderSysCompareBar();
      renderSystemTable();
    });
  });
}

const SYS_CMP_ROWS = [
  { label: "厂商", get: s => vendorTag(s.vendor) },
  { label: "架构代际", get: s => ARCHS[s.arch].name },
  { label: "发布时间", get: s => s.release },
  { label: "芯片规模", get: s => s.gpus },
  { label: "互联域卡数", get: s => s.metrics && s.metrics.chips ? s.metrics.chips.toLocaleString("zh-CN") + " 颗" : "-", num: s => s.metrics ? s.metrics.chips : null },
  { label: "主机 CPU", get: s => s.cpu },
  { label: "BF16 稠密算力", get: s => fmtSysPF(s.compute.bf16), num: s => s.compute.bf16 },
  { label: "FP8 稠密算力", get: s => fmtSysPF(s.compute.fp8), num: s => s.compute.fp8 },
  { label: "FP4 稠密算力", get: s => fmtSysPF(s.compute.fp4), num: s => s.compute.fp4 },
  { label: "总显存", get: s => s.totalMem, num: s => s.metrics ? s.metrics.hbmTB : null },
  { label: "聚合显存带宽", get: s => s.memBw, num: s => s.metrics ? s.metrics.memBwTBs : null },
  { label: "超节点互联聚合带宽", get: s => s.metrics && s.metrics.scaleUpTBs ? fmtSysNum(s.metrics.scaleUpTBs, "TB/s") + (s.metrics.scaleUpTBs >= 1000 ? "" : " TB/s") : "-", num: s => s.metrics ? s.metrics.scaleUpTBs : null },
  { label: "互联域详情", get: s => `<div style="max-width:240px;white-space:normal;font-size:12px;text-align:left">${s.nvlinkDomain}</div>` },
  { label: "水平扩展网络", get: s => `<div style="max-width:240px;white-space:normal;font-size:12px;text-align:left">${s.network}</div>` },
  { label: "机柜数 / 形态", get: s => s.form },
  { label: "功耗", get: s => s.power },
  { label: "核心亮点", get: s => `<div style="max-width:240px;white-space:normal;font-size:12px;color:var(--text-dim);text-align:left">${s.note}</div>` },
];

function showSystemCompare() {
  const picked = [...state.sysCompare].map(id => SYSTEMS.find(s => s.id === id)).filter(Boolean);
  if (picked.length < 2) return;
  const mask = document.getElementById("cmp-modal");
  if (!mask) return;
  const titleEl = mask.querySelector("h2");
  if (titleEl) titleEl.innerHTML = `整机 / 超节点横向对比 <span style="font-size:12px;color:var(--text-dim);font-weight:400">绿色 = 该行最优 · 注意单柜与多柜满配口径差异</span>`;
  const table = mask.querySelector("table");
  table.innerHTML =
    `<thead><tr><th>维度</th>${picked.map(s => {
      const vg = getVGroup(s.vendor);
      const cls = vg === "huawei" ? "th-hw" : vg === "domestic" ? "th-dom" : vg === "intl" ? "th-intl" : "";
      return `<th class="${cls}">${s.name}</th>`;
    }).join("")}</tr></thead>` +
    `<tbody>` + SYS_CMP_ROWS.map(r => {
      let best = null;
      if (r.num) {
        const vals = picked.map(s => r.num(s)).filter(v => v != null);
        if (vals.length > 0) best = Math.max(...vals);
      }
      return `<tr><td>${r.label}</td>${picked.map(s => {
        const isBest = r.num && r.num(s) != null && r.num(s) === best;
        return `<td class="${isBest ? "best" : ""}">${r.get(s)}</td>`;
      }).join("")}</tr>`;
    }).join("") + `</tbody>`;
  mask.classList.add("show");
}

function initSystemControls() {
  const search = document.getElementById("sys-search-box");
  if (search) {
    search.addEventListener("input", () => {
      state.sysSearch = search.value.trim();
      renderSystemTable();
      renderSystems("sys-cards", s => getFilteredSystems().includes(s));
    });
  }
  document.querySelectorAll(".chip[data-sys-vgroup]").forEach(chip => {
    chip.addEventListener("click", () => {
      document.querySelectorAll(".chip[data-sys-vgroup]").forEach(c => c.classList.remove("on"));
      chip.classList.add("on");
      state.sysVgroup = chip.dataset.sysVgroup;
      renderSystemTable();
      renderSystems("sys-cards", s => getFilteredSystems().includes(s));
    });
  });
  const superChip = document.getElementById("chip-supernode-only");
  if (superChip) {
    superChip.addEventListener("click", () => {
      state.sysSuperOnly = !state.sysSuperOnly;
      superChip.classList.toggle("on");
      renderSystemTable();
      renderSystems("sys-cards", s => getFilteredSystems().includes(s));
    });
  }
  const sysCmpBtn = document.querySelector("#sys-cmp-bar .btn");
  if (sysCmpBtn) sysCmpBtn.addEventListener("click", showSystemCompare);
  const sysClearBtn = document.querySelector("#sys-cmp-bar .btn.ghost");
  if (sysClearBtn) sysClearBtn.addEventListener("click", () => {
    state.sysCompare.clear();
    renderSysCompareBar();
    renderSystemTable();
  });
}

// ---------- 卡片视图 ----------
function renderCards(containerId, filterFn) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = GPUS.filter(filterFn);
  el.innerHTML = list.map((g, i) => {
    const vg = getVGroup(g.vendor);
    return `
    <div class="gpu-card" data-arch="${g.arch}" data-vgroup="${vg}" style="animation-delay:${Math.min(i * 45, 420)}ms">
      <h3>${g.name} ${vendorTag(g.vendor)} ${archTag(g)}${extraTags(g)}</h3>
      <div class="meta"><span>${g.release}</span><span>${g.process}</span><span>${g.form}</span></div>
      <div class="spec-rows">
        <div><span class="k">BF16/FP16</span><span class="v">${fmtNum(g.compute.bf16 ?? g.compute.fp16)} TF</span></div>
        <div><span class="k">FP8</span><span class="v">${fmtNum(g.compute.fp8)} TF</span></div>
        <div><span class="k">FP4</span><span class="v">${fmtNum(g.compute.fp4)} TF</span></div>
        <div><span class="k">INT8</span><span class="v">${fmtNum(g.compute.int8)} TOPS</span></div>
        <div><span class="k">显存</span><span class="v">${g.mem.size} GB ${g.mem.type}</span></div>
        <div><span class="k">带宽</span><span class="v">${fmtNum(g.mem.bw)} GB/s</span></div>
        <div><span class="k">卡间互联</span><span class="v">${g.ic.nvlink ? fmtNum(g.ic.nvlink) + " GB/s" : "-"}</span></div>
        <div><span class="k">功耗</span><span class="v">${g.tdp != null ? g.tdp + " W" : "-"}</span></div>
      </div>
      <div class="note">${g.note || ""}</div>
    </div>`;
  }).join("");
}

// ---------- 系统卡片 ----------
function renderSystems(containerId, filterFn) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const list = SYSTEMS.filter(filterFn || (() => true));
  el.innerHTML = list.map((s, i) => {
    const vg = getVGroup(s.vendor);
    const featured = s.highlight && vg === "huawei" ? " featured" : "";
    return `
    <div class="gpu-card${featured}" data-arch="${s.arch}" data-vgroup="${vg}" style="animation-delay:${Math.min(i * 50, 420)}ms">
      <h3>${s.name} ${vendorTag(s.vendor)} <span class="tag arch-${s.arch}">${ARCHS[s.arch].name}</span>${sysExtraTags(s)}</h3>
      <div class="meta"><span>${s.release}</span><span>${s.form}</span></div>
      <div class="spec-rows">
        <div><span class="k">算力卡</span><span class="v" style="font-size:11.5px">${s.gpus}</span></div>
        <div><span class="k">主机 CPU</span><span class="v" style="font-size:11.5px">${s.cpu}</span></div>
        <div><span class="k">总显存</span><span class="v">${s.totalMem}</span></div>
        <div><span class="k">聚合带宽</span><span class="v">${s.memBw}</span></div>
        <div><span class="k">BF16 稠密</span><span class="v">${fmtSysPF(s.compute.bf16)}</span></div>
        <div><span class="k">FP8 稠密</span><span class="v">${fmtSysPF(s.compute.fp8)}</span></div>
        <div><span class="k">FP4 稠密</span><span class="v">${fmtSysPF(s.compute.fp4)}</span></div>
        <div><span class="k">功耗</span><span class="v" style="font-size:11.5px">${s.power}</span></div>
        <div style="grid-column:1/-1"><span class="k">超节点互联域</span><span class="v" style="font-size:11.5px">${s.nvlinkDomain}</span></div>
        <div style="grid-column:1/-1"><span class="k">水平网络</span><span class="v" style="font-size:11.5px">${s.network}</span></div>
      </div>
      <div class="note">${s.note || ""}</div>
    </div>`;
  }).join("");
}

// ---------- 纯 SVG Roofline 散点图 (显存带宽 vs. 算力) ----------
function renderRooflineChart(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;

  let metric = "bf16";
  const activeGroups = new Set(["nvidia", "intl", "huawei", "domestic"]);

  const METRICS = {
    bf16: { label: "BF16 / FP16 (TF)", get: g => g.compute.bf16 ?? g.compute.fp16, unit: "TF" },
    fp8:  { label: "FP8 (TF)",         get: g => g.compute.fp8, unit: "TF" },
    fp4:  { label: "FP4 (TF)",         get: g => g.compute.fp4, unit: "TF" },
    int8: { label: "INT8 (TOPS)",      get: g => g.compute.int8, unit: "TOPS" },
  };

  const HIGHLIGHT_LABELS = new Set([
    "a100-sxm-80", "h100-sxm", "h200-sxm", "h20", "b200", "b300", "vr200", "rubin-cpx", "rubin-ultra",
    "mi300x", "mi325x", "mi355x", "tpu-v5p", "tpu-v6e", "tpu-ironwood", "trainium2", "trainium3", "gaudi-3-oam",
    "ascend-910b1", "ascend-910c", "ascend-950pr", "ascend-950dt", "ascend-960dt", "ascend-960pr", "ascend-970",
    "cambricon-mlu590", "mtt-s5000", "kunlunxin-p800", "biren-br100", "metax-c550", "hygon-k100-ai"
  ]);

  wrap.innerHTML = `
    <div class="chart-card">
      <div class="chart-controls">
        <span class="toolbar-label">精度</span>
        ${Object.entries(METRICS).map(([k, m]) =>
          `<span class="chip${k === metric ? " on" : ""}" data-rf-metric="${k}">${m.label}</span>`
        ).join("")}
        <span class="toolbar-label" style="margin-left:8px">阵营</span>
        <span class="chip on" data-rf-group="nvidia">NVIDIA</span>
        <span class="chip chip-intl on" data-rf-group="intl">海外其他</span>
        <span class="chip chip-hw on" data-rf-group="huawei">华为昇腾</span>
        <span class="chip chip-dom on" data-rf-group="domestic">国产其他</span>
        <div class="chart-legend">
          <span class="lg-item"><span class="lg-dot nv"></span>NVIDIA</span>
          <span class="lg-item"><span class="lg-dot intl"></span>海外其他</span>
          <span class="lg-item"><span class="lg-dot hw"></span>华为昇腾</span>
          <span class="lg-item"><span class="lg-dot dom"></span>国产其他</span>
        </div>
      </div>
      <div class="roofline-wrap">
        <svg class="roofline-svg" viewBox="0 0 980 460" role="img" aria-label="显存带宽与算力 Roofline 散点图"></svg>
        <div class="chart-tooltip"></div>
      </div>
      <p style="font-size:12px;color:var(--text-faint);margin-top:10px">
        提示：横纵坐标均采用对数刻度；灰色斜虚线表示算存比（Roofline 拐点，单位 FLOPs/Byte），越靠右下越偏「带宽充裕型（Decode 友好）」，越靠左上越偏「算力密集型（Prefill/训练友好）」。点击任意数据点可加入下方对比栏。
      </p>
    </div>
  `;

  const svg = wrap.querySelector("svg");
  const tooltip = wrap.querySelector(".chart-tooltip");
  const W = 980, H = 460;
  const pad = { l: 74, r: 34, t: 28, b: 54 };
  const pw = W - pad.l - pad.r;
  const ph = H - pad.t - pad.b;

  function draw() {
    const m = METRICS[metric];
    const pts = GPUS.filter(g => activeGroups.has(getVGroup(g.vendor)) && m.get(g) != null && g.mem.bw > 0);
    if (!pts.length) {
      svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" fill="#87867f" font-size="14">当前筛选条件下暂无该精度公开数据</text>`;
      return;
    }

    const xs = pts.map(g => g.mem.bw);
    const ys = pts.map(g => m.get(g));
    const minX = Math.pow(10, Math.floor(Math.log10(Math.min(...xs) * 0.75)));
    const maxX = Math.pow(10, Math.ceil(Math.log10(Math.max(...xs) * 1.4)));
    const minY = Math.pow(10, Math.floor(Math.log10(Math.min(...ys) * 0.7)));
    const maxY = Math.pow(10, Math.ceil(Math.log10(Math.max(...ys) * 1.5)));

    const sx = v => pad.l + ((Math.log10(v) - Math.log10(minX)) / (Math.log10(maxX) - Math.log10(minX))) * pw;
    const sy = v => pad.t + ph - ((Math.log10(v) - Math.log10(minY)) / (Math.log10(maxY) - Math.log10(minY))) * ph;

    let html = "";
    // 网格线
    const xTicks = [200, 500, 1000, 2000, 4000, 8000, 16000, 32000].filter(v => v >= minX && v <= maxX);
    const yTicks = [50, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000].filter(v => v >= minY && v <= maxY);

    html += `<rect x="${pad.l}" y="${pad.t}" width="${pw}" height="${ph}" fill="#faf9f0" rx="8" stroke="#dedbce"/>`;

    // 算存比斜线 (AI = Y*1000 / X)
    const intensities = [50, 150, 300, 600, 1500, 3000];
    intensities.forEach(ai => {
      // y = ai * x / 1000
      let x1 = minX, y1 = (ai * x1) / 1000;
      if (y1 < minY) { y1 = minY; x1 = (y1 * 1000) / ai; }
      let x2 = maxX, y2 = (ai * x2) / 1000;
      if (y2 > maxY) { y2 = maxY; x2 = (y2 * 1000) / ai; }
      if (x1 <= maxX && x2 >= minX && y1 <= maxY && y2 >= minY) {
        html += `<line x1="${sx(x1).toFixed(1)}" y1="${sy(y1).toFixed(1)}" x2="${sx(x2).toFixed(1)}" y2="${sy(y2).toFixed(1)}" stroke="#d8d4c5" stroke-dasharray="4 4" stroke-width="1"/>`;
        const lx = sx(x2) - 4, ly = sy(y2) + 12;
        if (lx > pad.l + 40 && ly < pad.t + ph - 10) {
          html += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="end" fill="#a09e94" font-size="10" font-family="ui-monospace, monospace">${ai} OP/B</text>`;
        }
      }
    });

    xTicks.forEach(v => {
      const x = sx(v);
      html += `<line x1="${x.toFixed(1)}" y1="${pad.t}" x2="${x.toFixed(1)}" y2="${pad.t + ph}" stroke="#ebe8dc"/>`;
      const lbl = v >= 1000 ? (v / 1000) + " TB/s" : v + " GB/s";
      html += `<text x="${x.toFixed(1)}" y="${H - 22}" text-anchor="middle" fill="#6b6a62" font-size="11" font-family="ui-monospace, monospace">${lbl}</text>`;
    });
    yTicks.forEach(v => {
      const y = sy(v);
      html += `<line x1="${pad.l}" y1="${y.toFixed(1)}" x2="${pad.l + pw}" y2="${y.toFixed(1)}" stroke="#ebe8dc"/>`;
      const lbl = v >= 1000 ? (v / 1000) + " P" : String(v);
      html += `<text x="${pad.l - 10}" y="${(y + 4).toFixed(1)}" text-anchor="end" fill="#6b6a62" font-size="11" font-family="ui-monospace, monospace">${lbl}</text>`;
    });

    // 轴标题
    html += `<text x="${pad.l + pw / 2}" y="${H - 4}" text-anchor="middle" fill="#57564f" font-size="12" font-weight="650">显存带宽 (Memory Bandwidth, 对数刻度)</text>`;
    html += `<text x="18" y="${pad.t + ph / 2}" text-anchor="middle" fill="#57564f" font-size="12" font-weight="650" transform="rotate(-90 18 ${pad.t + ph / 2})">${m.label} Dense 算力 (对数刻度)</text>`;

    // 数据点 (先画 NVIDIA/Domestic/Intl，最后画华为昇腾保证最清晰可见)
    const order = { nvidia: 0, domestic: 1, intl: 2, huawei: 3 };
    pts.sort((a, b) => order[getVGroup(a.vendor)] - order[getVGroup(b.vendor)]);

    const allCoords = pts.map(g => ({ id: g.id, x: sx(g.mem.bw), y: sy(m.get(g)) }));
    const placedBoxes = [];

    function estWidth(str) {
      let w = 0;
      for (const ch of str) w += ch.charCodeAt(0) > 127 ? 10.6 : 6.4;
      return w + 4;
    }

    function boxesOverlap(a, b) {
      return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
    }

    let labelsHtml = "";

    pts.forEach(g => {
      const vg = getVGroup(g.vendor);
      const x = sx(g.mem.bw);
      const y = sy(m.get(g));
      const color = vg === "huawei" ? "#cf0a2c" : vg === "domestic" ? "#2b59c3" : vg === "intl" ? "#0f766e" : "#5d9600";
      const fill = vg === "huawei" ? "#cf0a2c" : vg === "domestic" ? "#2b59c3" : vg === "intl" ? "#0f766e" : "#76b900";

      html += `<g class="rf-pt" data-id="${g.id}" style="cursor:pointer">`;
      if (g.future) {
        html += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="10.5" fill="none" stroke="${color}" stroke-dasharray="2.5 2.5" stroke-width="1.3" opacity="0.65"/>`;
      }
      if (vg === "huawei") {
        html += `<polygon points="${x.toFixed(1)},${(y - 7.5).toFixed(1)} ${(x + 7.5).toFixed(1)},${y.toFixed(1)} ${x.toFixed(1)},${(y + 7.5).toFixed(1)} ${(x - 7.5).toFixed(1)},${y.toFixed(1)}" fill="${fill}" stroke="#fff" stroke-width="1.6"/>`;
      } else if (vg === "intl") {
        html += `<polygon points="${x.toFixed(1)},${(y - 7.2).toFixed(1)} ${(x + 6.8).toFixed(1)},${(y + 5.6).toFixed(1)} ${(x - 6.8).toFixed(1)},${(y + 5.6).toFixed(1)}" fill="${fill}" stroke="#fff" stroke-width="1.5"/>`;
      } else if (vg === "domestic") {
        html += `<rect x="${(x - 5.5).toFixed(1)}" y="${(y - 5.5).toFixed(1)}" width="11" height="11" rx="2.5" fill="${fill}" stroke="#fff" stroke-width="1.5"/>`;
      } else {
        html += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6" fill="${fill}" stroke="#fff" stroke-width="1.5"/>`;
      }
      html += `</g>`;

      if (HIGHLIGHT_LABELS.has(g.id)) {
        const shortName = g.name
          .replace("Ascend ", "昇腾 ")
          .replace("AMD Instinct ", "")
          .replace("Google TPU ", "TPU ")
          .replace(" (Trillium)", "")
          .replace(" (v7)", "")
          .replace("AWS Trainium", "Trn")
          .replace(" (Trn2)", "")
          .replace(" (Trn3)", "")
          .replace("Intel Gaudi 3 OAM (HL-325L)", "Gaudi 3")
          .replace(" (A2 满血)", "")
          .replace(" (A3 双 Die)", "")
          .replace(" (Atlas 350)", "")
          .replace(" (A5)", "")
          .replace(" (A6)", "")
          .replace(" (96GB HBM3)", "")
          .replace(" (Blackwell Ultra)", "")
          .replace("A100 80GB SXM", "A100 80G")
          .replace("H100 SXM", "H100")
          .replace("H200 SXM", "H200")
          .replace("Rubin GPU (VR200)", "VR200")
          .replace("寒武纪 思元 590 (MLU590)", "思元590")
          .replace("海光 DCU 深算二号 (K100-AI)", "海光K100")
          .replace("摩尔线程 MTT S5000", "MTT S5000")
          .replace("昆仑芯 P800 (3代)", "昆仑芯P800")
          .replace("壁仞 壁砺 BR100", "壁砺BR100")
          .replace("沐曦 曦云 C550", "曦云C550");

        const tw = estWidth(shortName);
        const th = 14;
        const candidates = [
          { dx: 11,  dy: 4,   anchor: "start" },
          { dx: -11, dy: 4,   anchor: "end" },
          { dx: 11,  dy: -11, anchor: "start" },
          { dx: -11, dy: -11, anchor: "end" },
          { dx: 11,  dy: 18,  anchor: "start" },
          { dx: -11, dy: 18,  anchor: "end" },
          { dx: 0,   dy: -14, anchor: "middle" },
          { dx: 0,   dy: 21,  anchor: "middle" },
          { dx: 18,  dy: -22, anchor: "start" },
          { dx: -18, dy: -22, anchor: "end" },
          { dx: 18,  dy: 28,  anchor: "start" },
          { dx: -18, dy: 28,  anchor: "end" },
          { dx: 0,   dy: -28, anchor: "middle" },
          { dx: 0,   dy: 34,  anchor: "middle" },
          { dx: 26,  dy: -34, anchor: "start" },
          { dx: -26, dy: -34, anchor: "end" },
          { dx: 26,  dy: 38,  anchor: "start" },
          { dx: -26, dy: 38,  anchor: "end" },
          { dx: 48,  dy: 4,   anchor: "start" },
          { dx: -48, dy: 4,   anchor: "end" },
        ];

        let chosen = candidates[0];
        let bestScore = Infinity;
        for (const c of candidates) {
          const lx = x + c.dx;
          const ly = y + c.dy;
          const x1 = c.anchor === "start" ? lx : c.anchor === "end" ? lx - tw : lx - tw / 2;
          const x2 = x1 + tw;
          const y1 = ly - th + 2;
          const y2 = ly + 3;
          let score = Math.hypot(c.dx, c.dy) * 0.25;
          if (x1 < pad.l + 4 || x2 > pad.l + pw - 4 || y1 < pad.t + 4 || y2 > pad.t + ph - 4) score += 10000;
          for (const b of placedBoxes) {
            if (boxesOverlap({ x1: x1 - 4, y1: y1 - 3, x2: x2 + 4, y2: y2 + 3 }, b)) score += 3000;
          }
          for (const pt of allCoords) {
            if (pt.x >= x1 - 9 && pt.x <= x2 + 9 && pt.y >= y1 - 9 && pt.y <= y2 + 9) score += 800;
          }
          if (score < bestScore) {
            bestScore = score;
            chosen = { ...c, lx, ly, box: { x1, y1, x2, y2 } };
          }
        }

        placedBoxes.push(chosen.box);
        if (Math.hypot(chosen.dx, chosen.dy) > 19) {
          labelsHtml += `<line x1="${x.toFixed(1)}" y1="${y.toFixed(1)}" x2="${chosen.lx.toFixed(1)}" y2="${(chosen.ly - 3).toFixed(1)}" stroke="${color}" stroke-width="0.9" opacity="0.5" pointer-events="none"/>`;
        }
        labelsHtml += `<text x="${chosen.lx.toFixed(1)}" y="${chosen.ly.toFixed(1)}" text-anchor="${chosen.anchor}" fill="${vg === "huawei" ? "#a30823" : vg === "intl" ? "#115e59" : "#2f2f2b"}" font-size="10.6" font-weight="${vg === "huawei" || vg === "intl" ? "700" : "600"}" style="pointer-events:none;paint-order:stroke;stroke:#faf9f0;stroke-width:3px;stroke-linejoin:round">${shortName}</text>`;
      }
    });

    html += labelsHtml;

    svg.innerHTML = html;

    svg.querySelectorAll(".rf-pt").forEach(pt => {
      const g = GPUS.find(x => x.id === pt.dataset.id);
      pt.addEventListener("mouseenter", e => {
        const val = m.get(g);
        const ai = ((val * 1000) / g.mem.bw).toFixed(0);
        tooltip.innerHTML = `
          <div class="tt-title">${g.name}</div>
          <div class="tt-row"><span>厂商 / 架构</span><b>${VENDORS[g.vendor].name} · ${ARCHS[g.arch].name}</b></div>
          <div class="tt-row"><span>${m.label}</span><b>${fmtNum(val)} ${m.unit}</b></div>
          <div class="tt-row"><span>显存</span><b>${g.mem.size} GB ${g.mem.type}</b></div>
          <div class="tt-row"><span>显存带宽</span><b>${fmtNum(g.mem.bw)} GB/s</b></div>
          <div class="tt-row"><span>算存比 (拐点)</span><b>${ai} OP/B</b></div>
          <div class="tt-row"><span>卡间互联</span><b>${g.ic.nvlink ? fmtNum(g.ic.nvlink) + " GB/s" : "-"}</b></div>
          <div style="margin-top:5px;font-size:11px;color:#b8b5a5">点击加入横向对比栏</div>
        `;
        tooltip.classList.add("show");
        moveTip(e);
      });
      pt.addEventListener("mousemove", moveTip);
      pt.addEventListener("mouseleave", () => tooltip.classList.remove("show"));
      pt.addEventListener("click", () => {
        if (state.compare.has(g.id)) state.compare.delete(g.id);
        else state.compare.add(g.id);
        renderCompareBar();
        renderTable();
      });
    });
  }

  function moveTip(e) {
    const rect = wrap.querySelector(".roofline-wrap").getBoundingClientRect();
    let left = e.clientX - rect.left + 14;
    let top = e.clientY - rect.top - 12;
    if (left + 280 > rect.width) left = e.clientX - rect.left - 290;
    if (top < 6) top = 6;
    tooltip.style.left = left + "px";
    tooltip.style.top = top + "px";
  }

  wrap.querySelectorAll("[data-rf-metric]").forEach(ch => {
    ch.addEventListener("click", () => {
      wrap.querySelectorAll("[data-rf-metric]").forEach(c => c.classList.remove("on"));
      ch.classList.add("on");
      metric = ch.dataset.rfMetric;
      draw();
    });
  });
  wrap.querySelectorAll("[data-rf-group]").forEach(ch => {
    ch.addEventListener("click", () => {
      const g = ch.dataset.rfGroup;
      activeGroups.has(g) ? activeGroups.delete(g) : activeGroups.add(g);
      ch.classList.toggle("on");
      draw();
    });
  });

  draw();
}

// ---------- 超节点多维可视化条形对比图 ----------
function renderSupernodeChart(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;

  let metric = "fp8";
  let superOnly = true;

  const METRICS = {
    fp8:        { label: "FP8 稠密算力",    unit: "PF",   get: s => s.compute.fp8 },
    fp4:        { label: "FP4 稠密算力",    unit: "PF",   get: s => s.compute.fp4 },
    bf16:       { label: "BF16 稠密算力",   unit: "PF",   get: s => s.compute.bf16 },
    hbmTB:      { label: "总显存 HBM",      unit: "TB",   get: s => s.metrics ? s.metrics.hbmTB : null },
    scaleUpTBs: { label: "超节点互联总带宽",unit: "TB/s", get: s => s.metrics ? s.metrics.scaleUpTBs : null },
    memBwTBs:   { label: "聚合显存带宽",    unit: "TB/s", get: s => s.metrics ? s.metrics.memBwTBs : null },
    chips:      { label: "单域互联卡数",    unit: "颗",   get: s => s.metrics ? s.metrics.chips : null },
  };

  wrap.innerHTML = `
    <div class="chart-card">
      <div class="chart-controls">
        <span class="toolbar-label">对比维度</span>
        ${Object.entries(METRICS).map(([k, m]) =>
          `<span class="chip${k === metric ? " on" : ""}" data-sn-metric="${k}">${m.label}</span>`
        ).join("")}
        <span class="chip chip-hw on" data-sn-only>仅看超节点</span>
        <div class="chart-legend">
          <span class="lg-item"><span class="lg-dot hw"></span>华为 Atlas 超节点</span>
          <span class="lg-item"><span class="lg-dot nv"></span>NVIDIA NVL / DGX</span>
          <span class="lg-item"><span class="lg-dot intl"></span>海外其他 (TPU/AWS/AMD)</span>
          <span class="lg-item"><span class="lg-dot dom"></span>国产其他超节点</span>
        </div>
      </div>
      <div class="bar-chart" id="${containerId}-bars"></div>
      <p style="font-size:12px;color:var(--text-faint);margin-top:12px">
        注：为清晰呈现跨数量级演进，条形长度采用开方比例映射。注意区分「单机柜超节点」（如 GB200/GB300 NVL72、VR NVL144、Atlas 950 64卡计算柜）与「跨柜全光超节点」（如 CloudMatrix 384 16柜、Atlas 950 8192卡 160柜、Atlas 960E 4096卡 NPO）。
      </p>
    </div>
  `;

  const barsEl = document.getElementById(`${containerId}-bars`);

  function draw() {
    const m = METRICS[metric];
    const items = SYSTEMS
      .filter(s => (!superOnly || s.supernode) && m.get(s) != null)
      .sort((a, b) => m.get(b) - m.get(a));

    if (!items.length) {
      barsEl.innerHTML = `<p style="color:var(--text-faint);font-size:13px">该维度下暂无公开数据。</p>`;
      return;
    }

    const maxV = Math.max(...items.map(s => m.get(s)));
    barsEl.innerHTML = items.map(s => {
      const val = m.get(s);
      const vg = getVGroup(s.vendor);
      const cls = vg === "huawei" ? "hw" : vg === "domestic" ? "dom" : vg === "intl" ? "intl" : "nv";
      const pct = Math.max(4, Math.round(Math.sqrt(val / maxV) * 100));
      const valStr = m.unit === "PF"
        ? fmtSysPF(val)
        : m.unit === "颗"
          ? val.toLocaleString("zh-CN") + " 颗"
          : fmtSysNum(val, m.unit) + (val >= 1000 ? "" : " " + m.unit);
      const rackNote = s.metrics && s.metrics.racks ? (s.metrics.racks >= 1 ? `${s.metrics.racks} 柜` : "单机") : "";
      return `
        <div class="bar-row" title="${(s.note || "").replace(/"/g, "&quot;")}">
          <div class="bar-name">${vendorTag(s.vendor)} <span>${s.name}</span></div>
          <div class="bar-track">
            <div class="bar-fill ${cls}" style="width:${pct}%">${pct >= 18 && rackNote ? rackNote : ""}</div>
          </div>
          <div class="bar-val">${valStr}</div>
        </div>
      `;
    }).join("");
  }

  wrap.querySelectorAll("[data-sn-metric]").forEach(ch => {
    ch.addEventListener("click", () => {
      wrap.querySelectorAll("[data-sn-metric]").forEach(c => c.classList.remove("on"));
      ch.classList.add("on");
      metric = ch.dataset.snMetric;
      draw();
    });
  });
  const onlyBtn = wrap.querySelector("[data-sn-only]");
  onlyBtn.addEventListener("click", () => {
    superOnly = !superOnly;
    onlyBtn.classList.toggle("on");
    draw();
  });

  draw();
}

// ---------- 全球训练卡多维排行条形对比图 (海内外同台对比) ----------
function renderTrainingRankChart(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;

  let metric = "fp8";
  let originScope = "all"; // all | intl | cn
  let hideFuture = false;

  const METRICS = {
    bf16:   { label: "BF16/FP16 算力", unit: "TF",   get: g => g.compute.bf16 ?? g.compute.fp16 },
    fp8:    { label: "FP8 稠密算力",    unit: "TF",   get: g => g.compute.fp8 },
    fp4:    { label: "FP4 稠密算力",    unit: "TF",   get: g => g.compute.fp4 },
    mem:    { label: "单卡显存容量",    unit: "GB",   get: g => g.mem.size },
    membw:  { label: "单卡显存带宽",    unit: "GB/s", get: g => g.mem.bw },
    nvlink: { label: "卡间高速互联",    unit: "GB/s", get: g => g.ic.nvlink },
  };

  wrap.innerHTML = `
    <div class="chart-card">
      <div class="chart-controls">
        <span class="toolbar-label">排行维度</span>
        ${Object.entries(METRICS).map(([k, m]) =>
          `<span class="chip${k === metric ? " on" : ""}" data-tr-metric="${k}">${m.label}</span>`
        ).join("")}
        <span class="toolbar-label" style="margin-left:8px">区域</span>
        <span class="chip on" data-tr-origin="all">全球全部</span>
        <span class="chip chip-intl" data-tr-origin="intl">仅看海外</span>
        <span class="chip chip-hw" data-tr-origin="cn">仅看国产</span>
        <span class="chip" data-tr-future>排除路线图</span>
        <div class="chart-legend">
          <span class="lg-item"><span class="lg-dot nv"></span>NVIDIA</span>
          <span class="lg-item"><span class="lg-dot intl"></span>海外其他 (AMD/TPU/AWS/Intel)</span>
          <span class="lg-item"><span class="lg-dot hw"></span>华为昇腾</span>
          <span class="lg-item"><span class="lg-dot dom"></span>国产其他</span>
        </div>
      </div>
      <div class="bar-chart" id="${containerId}-bars"></div>
      <p style="font-size:12px;color:var(--text-faint);margin-top:12px">
        注：仅统计单卡口径（排除双芯合封超级芯片 GB200 以免重复口径对比）；条形长度采用开方比例映射以兼顾跨代数量级。点击任意一行可直接加入底部横向对比栏。
      </p>
    </div>
  `;

  const barsEl = document.getElementById(`${containerId}-bars`);

  function draw() {
    const m = METRICS[metric];
    const items = GPUS
      .filter(g => {
        if (g.cat !== "train" || g.id === "gb200") return false;
        if (hideFuture && g.future) return false;
        if (originScope !== "all" && VENDORS[g.vendor].origin !== originScope) return false;
        return m.get(g) != null;
      })
      .sort((a, b) => m.get(b) - m.get(a));

    if (!items.length) {
      barsEl.innerHTML = `<p style="color:var(--text-faint);font-size:13px">当前筛选条件下暂无公开数据。</p>`;
      return;
    }

    const maxV = Math.max(...items.map(g => m.get(g)));
    barsEl.innerHTML = items.map(g => {
      const val = m.get(g);
      const vg = getVGroup(g.vendor);
      const cls = vg === "huawei" ? "hw" : vg === "domestic" ? "dom" : vg === "intl" ? "intl" : "nv";
      const pct = Math.max(5, Math.round(Math.sqrt(val / maxV) * 100));
      let valStr;
      if (m.unit === "TF" && val >= 1000) {
        valStr = (val / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + " PF";
      } else if (m.unit === "GB/s" && val >= 1000) {
        valStr = (val / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + " TB/s";
      } else {
        valStr = val.toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " " + m.unit;
      }
      const badge = g.future ? "路线图" : g.china ? "特供" : g.mem.type;
      return `
        <div class="bar-row tr-bar-row" data-tr-id="${g.id}" style="cursor:pointer" title="${(g.note || "").replace(/"/g, "&quot;")}（点击加入对比）">
          <div class="bar-name">${vendorTag(g.vendor)} <span>${g.name}</span></div>
          <div class="bar-track">
            <div class="bar-fill ${cls}" style="width:${pct}%">${pct >= 22 ? badge : ""}</div>
          </div>
          <div class="bar-val">${valStr}</div>
        </div>
      `;
    }).join("");

    barsEl.querySelectorAll(".tr-bar-row").forEach(row => {
      row.addEventListener("click", () => {
        const id = row.dataset.trId;
        if (state.compare.has(id)) state.compare.delete(id);
        else state.compare.add(id);
        renderCompareBar();
        renderTable();
      });
    });
  }

  wrap.querySelectorAll("[data-tr-metric]").forEach(ch => {
    ch.addEventListener("click", () => {
      wrap.querySelectorAll("[data-tr-metric]").forEach(c => c.classList.remove("on"));
      ch.classList.add("on");
      metric = ch.dataset.trMetric;
      draw();
    });
  });
  wrap.querySelectorAll("[data-tr-origin]").forEach(ch => {
    ch.addEventListener("click", () => {
      wrap.querySelectorAll("[data-tr-origin]").forEach(c => c.classList.remove("on"));
      ch.classList.add("on");
      originScope = ch.dataset.trOrigin;
      draw();
    });
  });
  const futBtn = wrap.querySelector("[data-tr-future]");
  if (futBtn) futBtn.addEventListener("click", () => {
    hideFuture = !hideFuture;
    futBtn.classList.toggle("on", hideFuture);
    draw();
  });

  draw();
}

// ---------- 工程派生指标表 (算存比 / 能效比 / 互联带宽比) ----------
function renderEfficiencyTable(containerId) {
  const wrap = document.getElementById(containerId);
  if (!wrap) return;

  let vgroup = "all";
  let sortKey = "bf16";
  let sortDir = -1;

  const EFF_COLS = [
    { key: "name",      label: "型号",          left: true, get: g => g.name },
    { key: "vendor",    label: "厂商",          left: true, get: g => VENDORS[g.vendor].name },
    { key: "bf16",      label: "BF16/FP16",     unit: "TF",   num: true, get: g => g.compute.bf16 ?? g.compute.fp16 },
    { key: "fp8",       label: "FP8",           unit: "TF",   num: true, get: g => g.compute.fp8 },
    { key: "membw",     label: "显存带宽",      unit: "GB/s", num: true, get: g => g.mem.bw },
    { key: "intensity", label: "BF16 算存比",   unit: "OP/B", num: true, get: g => calcIntensity(g) },
    { key: "eff",       label: "BF16 能效",     unit: "TF/W", num: true, get: g => calcEff(g) },
    { key: "icRatio",   label: "互联/显存比",   unit: "×",    num: true, get: g => (g.ic.nvlink && g.mem.bw) ? g.ic.nvlink / g.mem.bw : null },
    { key: "memsize",   label: "显存容量",      unit: "GB",   num: true, get: g => g.mem.size },
  ];

  wrap.innerHTML = `
    <div class="toolbar">
      <span class="chip on" data-ef-vg="all">全部主力卡</span>
      <span class="chip chip-hw" data-ef-vg="huawei">华为昇腾</span>
      <span class="chip" data-ef-vg="nvidia">NVIDIA</span>
      <span class="chip chip-intl" data-ef-vg="intl">海外其他</span>
      <span class="chip chip-dom" data-ef-vg="domestic">国产其他</span>
      <span class="spacer"></span>
      <span class="count" id="${containerId}-cnt"></span>
    </div>
    <div class="table-wrap">
      <table class="gpu-table compact">
        <thead id="${containerId}-head"></thead>
        <tbody id="${containerId}-body"></tbody>
      </table>
    </div>
  `;

  function draw() {
    const head = document.getElementById(`${containerId}-head`);
    const body = document.getElementById(`${containerId}-body`);
    const cnt = document.getElementById(`${containerId}-cnt`);

    let list = GPUS.filter(g => g.cat !== "consumer");
    if (vgroup !== "all") list = list.filter(g => getVGroup(g.vendor) === vgroup);

    const col = EFF_COLS.find(c => c.key === sortKey);
    if (col) {
      list.sort((a, b) => {
        const va = col.get(a), vb = col.get(b);
        if (va == null) return 1;
        if (vb == null) return -1;
        if (typeof va === "string") return va.localeCompare(vb, "zh-CN") * sortDir;
        return (va - vb) * sortDir;
      });
    }

    const maxes = {};
    EFF_COLS.forEach(c => {
      if (c.num) maxes[c.key] = Math.max(...list.map(g => c.get(g) ?? -Infinity));
    });

    head.innerHTML = "<tr>" + EFF_COLS.map(c => {
      const sorted = sortKey === c.key;
      const arrow = sorted ? `<span class="arrow">${sortDir === 1 ? "▲" : "▼"}</span>` : "";
      const unit = c.unit ? `<br><span class="unit">${c.unit}</span>` : "";
      return `<th class="${sorted ? "sorted" : ""}${c.left ? " left" : ""}" data-efkey="${c.key}">${c.label}${arrow}${unit}</th>`;
    }).join("") + "</tr>";

    body.innerHTML = list.map(g => {
      const vg = getVGroup(g.vendor);
      return `<tr data-vgroup="${vg}" title="${(g.note || "").replace(/"/g, "&quot;")}">` + EFF_COLS.map(c => {
        if (c.key === "name") return `<td class="name">${g.name}${extraTags(g)}</td>`;
        if (c.key === "vendor") return `<td class="left">${vendorTag(g.vendor)}</td>`;
        const v = c.get(g);
        const isMax = v != null && v === maxes[c.key] && list.length > 1;
        const p = v != null && maxes[c.key] > 0 ? Math.round(Math.sqrt(v / maxes[c.key]) * 86) : 0;
        let text = "-";
        if (v != null) {
          if (c.key === "eff" || c.key === "icRatio") text = v.toFixed(2);
          else if (c.key === "intensity") text = Math.round(v).toLocaleString("zh-CN");
          else text = fmtNum(v);
        }
        return `<td class="num ${isMax ? "best" : v == null ? "dim" : ""}" style="--p:${p}%">${text}</td>`;
      }).join("") + "</tr>";
    }).join("");

    if (cnt) cnt.textContent = `${list.length} 款数据中心卡`;

    head.querySelectorAll("th").forEach(th => {
      th.addEventListener("click", () => {
        const k = th.dataset.efkey;
        if (sortKey === k) sortDir *= -1;
        else { sortKey = k; sortDir = -1; }
        draw();
      });
    });
  }

  wrap.querySelectorAll("[data-ef-vg]").forEach(ch => {
    ch.addEventListener("click", () => {
      wrap.querySelectorAll("[data-ef-vg]").forEach(c => c.classList.remove("on"));
      ch.classList.add("on");
      vgroup = ch.dataset.efVg;
      draw();
    });
  });

  draw();
}

// ---------- 初始化 ----------
document.addEventListener("DOMContentLoaded", () => {
  renderTableHead();
  renderTable();
  initToolbar();
  renderCompareBar();

  renderSystemTableHead();
  renderSystemTable();
  initSystemControls();
  renderSysCompareBar();

  const hs = document.getElementById("hero-stats");
  if (hs && !hs.dataset.custom) {
    const intlCount = GPUS.filter(g => getVGroup(g.vendor) === "intl").length;
    const hwCount = GPUS.filter(g => getVGroup(g.vendor) === "huawei").length;
    const domCount = GPUS.filter(g => getVGroup(g.vendor) === "domestic").length;
    const superCount = SYSTEMS.filter(s => s.supernode).length;
    const stats = [
      [GPUS.length, "款 AI 算力芯片", ""],
      [intlCount, "款海外其他 (AMD/TPU/AWS/Intel)", "stat-intl"],
      [hwCount, "款华为昇腾", "stat-hw"],
      [domCount, "款国产其他公卡", "stat-dom"],
      [SYSTEMS.length, `套整机与超节点 (含 ${superCount} 超节点)`, ""],
      [Object.keys(VENDORS).length, "家国内外厂商", ""],
    ];
    hs.innerHTML = stats.map(([n, l, cls]) =>
      `<div class="stat ${cls}"><div class="num">${n}</div><div class="lbl">${l}</div></div>`
    ).join("");
  }

  document.querySelectorAll(".cat-card").forEach((c, i) => {
    c.style.animationDelay = Math.min(i * 45, 420) + "ms";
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
