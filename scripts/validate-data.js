#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const DATA_PATH = path.resolve(__dirname, "..", "assets", "data.js");
const COMPUTE_KEYS = ["fp64", "fp64tc", "fp32", "tf32", "fp16", "bf16", "fp8", "fp4", "int8"];
const SYS_COMPUTE_KEYS = ["bf16", "fp8", "fp4"];
const SYS_METRIC_KEYS = ["chips", "hbmTB", "memBwTBs", "scaleUpTBs", "powerKW", "racks"];
const VALID_GROUPS = new Set(["nvidia", "intl", "huawei", "domestic"]);

const errors = [];

function err(msg) {
  errors.push(msg);
}

function isNonEmptyString(v) {
  return typeof v === "string" && v.trim().length > 0;
}

function isPositiveNumOrNull(v) {
  return v === null || (typeof v === "number" && Number.isFinite(v) && v > 0);
}

function loadData() {
  const source = fs.readFileSync(DATA_PATH, "utf8");
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(
    `${source}\n;globalThis.__EXPORT__ = { VENDORS, ARCHS, CATS, GPUS, SYSTEMS };`,
    sandbox,
    { filename: "assets/data.js" }
  );
  return sandbox.__EXPORT__;
}

function validate() {
  let data;
  try {
    data = loadData();
  } catch (e) {
    console.error(`❌ 无法加载 assets/data.js: ${e.message}`);
    process.exit(1);
  }

  const { VENDORS, ARCHS, CATS, GPUS, SYSTEMS } = data;

  if (!VENDORS || typeof VENDORS !== "object") err("VENDORS 必须是非空对象");
  if (!ARCHS || typeof ARCHS !== "object") err("ARCHS 必须是非空对象");
  if (!CATS || typeof CATS !== "object") err("CATS 必须是非空对象");
  if (!Array.isArray(GPUS) || GPUS.length === 0) err("GPUS 必须是非空数组");
  if (!Array.isArray(SYSTEMS) || SYSTEMS.length === 0) err("SYSTEMS 必须是非空数组");

  if (errors.length > 0) return finish(data);

  // Validate VENDORS
  for (const [key, val] of Object.entries(VENDORS)) {
    if (!val || !isNonEmptyString(val.name)) err(`VENDORS.${key}.name 必须是非空字符串`);
    if (!val || !isNonEmptyString(val.short)) err(`VENDORS.${key}.short 必须是非空字符串`);
    if (!val || !VALID_GROUPS.has(val.group)) {
      err(`VENDORS.${key}.group 必须是 nvidia / intl / huawei / domestic 之一`);
    }
    if (!val || !["intl", "cn"].includes(val.origin)) {
      err(`VENDORS.${key}.origin 必须是 intl 或 cn`);
    }
  }

  // Validate ARCHS
  for (const [key, val] of Object.entries(ARCHS)) {
    if (!val || !isNonEmptyString(val.name)) err(`ARCHS.${key}.name 必须是非空字符串`);
    if (!val || typeof val.year !== "number" || !Number.isInteger(val.year)) {
      err(`ARCHS.${key}.year 必须是整数年份`);
    }
    if (val && val.vendor !== undefined && !(val.vendor in VENDORS)) {
      err(`ARCHS.${key}.vendor "${val.vendor}" 未在 VENDORS 中定义`);
    }
  }

  // Validate CATS
  for (const [key, val] of Object.entries(CATS)) {
    if (!isNonEmptyString(val)) err(`CATS.${key} 必须是非空字符串`);
  }

  // Validate GPUS
  const gpuIds = new Set();
  GPUS.forEach((g, idx) => {
    const label = `GPUS[${idx}] (${g && g.id ? g.id : "unknown"})`;
    if (!g || typeof g !== "object") {
      err(`${label}: 必须是对象`);
      return;
    }

    if (!isNonEmptyString(g.id) || !/^[a-z0-9-]+$/.test(g.id)) {
      err(`${label}: id 仅允许小写字母、数字和短横线`);
    } else if (gpuIds.has(g.id)) {
      err(`${label}: 重复的 id "${g.id}"`);
    } else {
      gpuIds.add(g.id);
    }

    for (const field of ["name", "release", "process", "form", "note"]) {
      if (!isNonEmptyString(g[field])) err(`${label}: 缺少或无效的 ${field}`);
    }

    if (!(g.vendor in VENDORS)) err(`${label}: vendor "${g.vendor}" 未在 VENDORS 中定义`);
    if (!(g.arch in ARCHS)) err(`${label}: arch "${g.arch}" 未在 ARCHS 中定义`);
    if (!(g.cat in CATS)) err(`${label}: cat "${g.cat}" 未在 CATS 中定义`);
    if (typeof g.china !== "boolean") err(`${label}: china 必须是 boolean`);
    if (g.future !== undefined && typeof g.future !== "boolean") {
      err(`${label}: future 存在时必须是 boolean`);
    }

    if (!g.compute || typeof g.compute !== "object") {
      err(`${label}: 缺少 compute 对象`);
    } else {
      for (const k of COMPUTE_KEYS) {
        if (!(k in g.compute)) {
          err(`${label}: compute 缺少字段 "${k}"`);
        } else if (!isPositiveNumOrNull(g.compute[k])) {
          err(`${label}: compute.${k} 必须是正数或 null，当前为 ${JSON.stringify(g.compute[k])}`);
        }
      }
      for (const k of Object.keys(g.compute)) {
        if (!COMPUTE_KEYS.includes(k)) {
          err(`${label}: compute 包含未知字段 "${k}"`);
        }
      }
    }

    if (!g.mem || typeof g.mem !== "object") {
      err(`${label}: 缺少 mem 对象`);
    } else {
      if (typeof g.mem.size !== "number" || !Number.isFinite(g.mem.size) || g.mem.size <= 0) {
        err(`${label}: mem.size 必须是正数`);
      }
      if (!isNonEmptyString(g.mem.type)) err(`${label}: mem.type 必须是非空字符串`);
      if (typeof g.mem.bw !== "number" || !Number.isFinite(g.mem.bw) || g.mem.bw <= 0) {
        err(`${label}: mem.bw 必须是正数`);
      }
    }

    if (!g.ic || typeof g.ic !== "object") {
      err(`${label}: 缺少 ic 对象`);
    } else {
      if (!isPositiveNumOrNull(g.ic.nvlink)) {
        err(`${label}: ic.nvlink 必须是正数或 null`);
      }
      if (g.ic.nvlinkGen !== null && !isNonEmptyString(g.ic.nvlinkGen)) {
        err(`${label}: ic.nvlinkGen 必须是非空字符串或 null`);
      }
      if (g.ic.pcie !== null && !isNonEmptyString(g.ic.pcie)) {
        err(`${label}: ic.pcie 必须是非空字符串或 null`);
      }
    }

    if (!isPositiveNumOrNull(g.tdp)) {
      err(`${label}: tdp 必须是正数或 null`);
    }
  });

  // Validate SYSTEMS
  const sysIds = new Set();
  SYSTEMS.forEach((s, idx) => {
    const label = `SYSTEMS[${idx}] (${s && s.id ? s.id : "unknown"})`;
    if (!s || typeof s !== "object") {
      err(`${label}: 必须是对象`);
      return;
    }

    if (!isNonEmptyString(s.id) || !/^[a-z0-9-]+$/.test(s.id)) {
      err(`${label}: id 仅允许小写字母、数字和短横线`);
    } else if (sysIds.has(s.id)) {
      err(`${label}: 重复的 id "${s.id}"`);
    } else {
      sysIds.add(s.id);
    }

    if (!(s.vendor in VENDORS)) err(`${label}: vendor "${s.vendor}" 未在 VENDORS 中定义`);
    if (!(s.arch in ARCHS)) err(`${label}: arch "${s.arch}" 未在 ARCHS 中定义`);
    if (s.supernode !== undefined && typeof s.supernode !== "boolean") {
      err(`${label}: supernode 存在时必须是 boolean`);
    }
    if (s.future !== undefined && typeof s.future !== "boolean") {
      err(`${label}: future 存在时必须是 boolean`);
    }

    for (const field of [
      "name", "release", "gpus", "cpu", "totalMem", "memBw",
      "nvlinkDomain", "network", "power", "form", "note",
    ]) {
      if (!isNonEmptyString(s[field])) err(`${label}: 缺少或无效的 ${field}`);
    }

    if (!s.compute || typeof s.compute !== "object") {
      err(`${label}: 缺少 compute 对象`);
    } else {
      for (const k of SYS_COMPUTE_KEYS) {
        if (!(k in s.compute)) {
          err(`${label}: compute 缺少字段 "${k}"`);
        } else if (!isPositiveNumOrNull(s.compute[k])) {
          err(`${label}: compute.${k} 必须是正数或 null`);
        }
      }
    }

    if (s.metrics !== undefined) {
      if (!s.metrics || typeof s.metrics !== "object") {
        err(`${label}: metrics 必须是对象`);
      } else {
        for (const k of SYS_METRIC_KEYS) {
          if (!(k in s.metrics)) {
            err(`${label}: metrics 缺少字段 "${k}"`);
          } else if (!isPositiveNumOrNull(s.metrics[k])) {
            err(`${label}: metrics.${k} 必须是正数或 null`);
          }
        }
      }
    }
  });

  return finish(data);
}

function finish(data) {
  if (errors.length > 0) {
    console.error(`❌ 数据校验失败（共 ${errors.length} 处错误）：\n`);
    for (const e of errors) console.error(`  - ${e}`);
    process.exit(1);
  }

  const nvCount = data.GPUS.filter(g => data.VENDORS[g.vendor].group === "nvidia").length;
  const intlCount = data.GPUS.filter(g => data.VENDORS[g.vendor].group === "intl").length;
  const hwCount = data.GPUS.filter(g => data.VENDORS[g.vendor].group === "huawei").length;
  const domCount = data.GPUS.filter(g => data.VENDORS[g.vendor].group === "domestic").length;
  const chinaCount = data.GPUS.filter(g => g.china).length;
  const futureCount = data.GPUS.filter(g => g.future).length;
  const superCount = data.SYSTEMS.filter(s => s.supernode).length;
  console.log(
    `✅ 数据校验通过：${data.GPUS.length} 款芯片（NVIDIA ${nvCount} / 海外其他 ${intlCount} / 华为昇腾 ${hwCount} / 国产其他 ${domCount}；含 ${chinaCount} 款特供、${futureCount} 款未上市），` +
    `${Object.keys(data.VENDORS).length} 家厂商，${Object.keys(data.ARCHS).length} 个架构，${data.SYSTEMS.length} 套整机与超节点（含 ${superCount} 套超节点）。`
  );
}

validate();
