// AI Infra 工程计算小工具：大模型显存估算与单卡/超节点配置推荐引擎 (零外部依赖)
// 依赖 assets/data.js (VENDORS, ARCHS, GPUS, SYSTEMS) 与 assets/app.js 的通用辅助函数

(function () {
  "use strict";

  // 常见主流开源/前沿模型结构预设 (精确层数、隐藏维度、KV 比例与 MLA 参数)
  const MODEL_PRESETS = [
    {
      id: "llama3-8b",
      label: "Llama 3.1 8B",
      tag: "Dense",
      totalB: 8,
      activeB: 8,
      isMoe: false,
      layers: 32,
      hidden: 4096,
      attn: "gqa4",
      weightPrec: "bf16",
      kvPrec: "bf16",
      seqLen: 8192,
      batch: 8,
      desc: "8B 稠密标杆（32层 / d=4096 / GQA 1/4）",
    },
    {
      id: "qwen3-32b",
      label: "Qwen3 32B",
      tag: "Dense",
      totalB: 32.8,
      activeB: 32.8,
      isMoe: false,
      layers: 64,
      hidden: 5120,
      attn: "gqa5",
      weightPrec: "bf16",
      kvPrec: "bf16",
      seqLen: 16384,
      batch: 8,
      desc: "32B 级企业推理主力（64层 / d=5120 / GQA 1/5）",
    },
    {
      id: "llama3-70b",
      label: "Llama 3.3 70B",
      tag: "Dense",
      totalB: 70.6,
      activeB: 70.6,
      isMoe: false,
      layers: 80,
      hidden: 8192,
      attn: "gqa8",
      weightPrec: "bf16",
      kvPrec: "bf16",
      seqLen: 16384,
      batch: 8,
      desc: "70B 级经典大模型（80层 / d=8192 / GQA 1/8）",
    },
    {
      id: "qwen3-235b",
      label: "Qwen3-235B-A22B",
      tag: "MoE",
      totalB: 235,
      activeB: 22,
      isMoe: true,
      layers: 94,
      hidden: 4096,
      attn: "gqa16",
      weightPrec: "fp8",
      kvPrec: "bf16",
      seqLen: 32768,
      batch: 16,
      desc: "235B 总参 / 22B 激活稀疏 MoE（94层 / d=4096 / GQA 1/16）",
    },
    {
      id: "llama3-405b",
      label: "Llama 3.1 405B",
      tag: "Dense",
      totalB: 405,
      activeB: 405,
      isMoe: false,
      layers: 126,
      hidden: 16384,
      attn: "gqa16",
      weightPrec: "fp8",
      kvPrec: "fp8",
      seqLen: 32768,
      batch: 8,
      desc: "405B 超大稠密模型（126层 / d=16384 / GQA 1/16）",
    },
    {
      id: "deepseek-r1-671b",
      label: "DeepSeek-V3/R1 671B",
      tag: "MoE+MLA",
      totalB: 671,
      activeB: 37,
      isMoe: true,
      layers: 61,
      hidden: 7168,
      attn: "mla",
      weightPrec: "fp8",
      kvPrec: "fp8",
      seqLen: 32768,
      batch: 32,
      desc: "671B 总参 / 37B 激活 + MLA 潜注意力压缩（61层 / d=7168）",
    },
    {
      id: "frontier-1t-moe",
      label: "万亿参数 MoE (1T-A60B)",
      tag: "1T MoE",
      totalB: 1000,
      activeB: 60,
      isMoe: true,
      layers: 80,
      hidden: 8192,
      attn: "mla",
      weightPrec: "fp4",
      kvPrec: "fp8",
      seqLen: 65536,
      batch: 64,
      desc: "1T 级前沿 MoE 模型（80层 / MLA / FP4 推理或超节点训练）",
    },
  ];

  const PREC_META = {
    fp32: { label: "FP32",      bytes: 4,   computeKey: "fp32" },
    bf16: { label: "BF16/FP16", bytes: 2,   computeKey: "bf16" },
    fp8:  { label: "FP8/INT8",  bytes: 1,   computeKey: "fp8" },
    fp4:  { label: "FP4/INT4",  bytes: 0.5, computeKey: "fp4" },
  };

  const ATTN_META = {
    mha:   { label: "MHA (标准多头 1:1)",         kvRatio: 1.0,    mla: false },
    gqa4:  { label: "GQA 1/4 (Llama 8B 级)",      kvRatio: 0.25,   mla: false },
    gqa5:  { label: "GQA 1/5 (Qwen 32B 级)",      kvRatio: 0.2,    mla: false },
    gqa8:  { label: "GQA 1/8 (Llama 70B 主流)",   kvRatio: 0.125,  mla: false },
    gqa16: { label: "GQA 1/16 (405B/235B 级)",    kvRatio: 0.0625, mla: false },
    mla:   { label: "MLA (DeepSeek 潜注意力压缩)", kvRatio: null,   mla: true },
  };

  const OPT_META = {
    adamw_fp32: { label: "AdamW 混合精度 (FP32 Master+m+v, 12B/参)", optBytes: 12, gradBytes: 2 },
    adamw_bf16: { label: "AdamW 纯 BF16 (m+v, 4B/参)",                optBytes: 4,  gradBytes: 2 },
    adamw_8bit: { label: "8-bit AdamW (m+v 量化, 2B/参)",             optBytes: 2,  gradBytes: 2 },
  };

  const calcState = {
    presetId: "deepseek-r1-671b",
    mode: "infer", // infer | lora | train
    totalB: 671,
    activeB: 37,
    isMoe: true,
    customArch: true,
    layers: 61,
    hidden: 7168,
    attn: "mla",
    weightPrec: "fp8",
    kvPrec: "fp8",
    seqLen: 32768,
    batch: 32,
    overheadPct: 15,
    // LoRA & Train
    loraRank: 16,
    optimizer: "adamw_fp32",
    gradCkpt: true,
    // 推荐筛选
    vendorScope: "all", // all | nvidia | intl | huawei | domestic | cn
    hideFuture: false,
    includeConsumer: true,
    gpuSort: "recommended", // recommended | cards | decode | compute | power
    recTab: "gpus", // gpus | systems
  };

  // 按参数量自动推算合理的 Transformer 层数与隐藏维度 (未手动覆盖时)
  function inferGeometry(totalB, activeB, isMoe) {
    const refB = isMoe ? Math.sqrt(Math.max(1, totalB) * Math.max(1, activeB)) : Math.max(0.5, totalB);
    const anchors = [
      [1,    22,  2048],
      [7,    32,  4096],
      [14,   40,  5120],
      [32,   64,  5120],
      [70,   80,  8192],
      [180,  96,  12288],
      [405,  126, 16384],
      [1000, 128, 20480],
    ];
    if (refB <= anchors[0][0]) return { layers: anchors[0][1], hidden: anchors[0][2] };
    if (refB >= anchors[anchors.length - 1][0]) {
      const last = anchors[anchors.length - 1];
      return { layers: last[1], hidden: last[2] };
    }
    for (let i = 0; i < anchors.length - 1; i++) {
      const [p0, l0, h0] = anchors[i];
      const [p1, l1, h1] = anchors[i + 1];
      if (refB >= p0 && refB <= p1) {
        const t = (Math.log(refB) - Math.log(p0)) / (Math.log(p1) - Math.log(p0));
        const layers = Math.round(l0 + (l1 - l0) * t);
        const hidden = Math.round((h0 + (h1 - h0) * t) / 256) * 256;
        return { layers, hidden };
      }
    }
    return { layers: 64, hidden: 8192 };
  }

  function fmtGB(gb) {
    if (gb == null || !Number.isFinite(gb)) return "-";
    if (gb >= 1000) return (gb / 1000).toLocaleString("zh-CN", { maximumFractionDigits: 2 }) + " TB";
    if (gb >= 100) return gb.toLocaleString("zh-CN", { maximumFractionDigits: 0 }) + " GB";
    return gb.toLocaleString("zh-CN", { maximumFractionDigits: 1 }) + " GB";
  }

  function snapCardCount(rawCards) {
    if (rawCards <= 1) return 1;
    if (rawCards <= 2) return 2;
    if (rawCards <= 4) return 4;
    if (rawCards <= 8) return 8;
    // 大于 8 卡按 8 卡标准节点整数倍对齐
    return Math.ceil(rawCards / 8) * 8;
  }

  // 核心显存计算引擎
  function computeEstimate() {
    const s = calcState;
    const totalB = Math.max(0.5, Number(s.totalB) || 7);
    const activeB = s.isMoe ? Math.min(totalB, Math.max(0.5, Number(s.activeB) || totalB * 0.1)) : totalB;
    const geom = s.customArch ? { layers: s.layers, hidden: s.hidden } : inferGeometry(totalB, activeB, s.isMoe);
    const L = geom.layers;
    const d = geom.hidden;
    const bw = PREC_META[s.weightPrec].bytes;
    const bkv = PREC_META[s.kvPrec].bytes;
    const attn = ATTN_META[s.attn] || ATTN_META.gqa8;
    const seq = Math.max(128, Number(s.seqLen) || 4096);
    const batch = Math.max(1, Number(s.batch) || 1);
    const ohRatio = Math.max(0, Number(s.overheadPct) || 0) / 100;

    // 1. 模型权重 (按十进制 GB 估算，偏工程保守以防 OOM)
    const weightsGB = totalB * bw;

    // KV Cache 每 token 字节数
    let kvBytesPerTok;
    if (attn.mla) {
      // DeepSeek MLA: compressed latent c_KV (512) + RoPE key (64) = 576 elems / layer / token
      kvBytesPerTok = L * 576 * bkv;
    } else {
      kvBytesPerTok = 2 * L * d * attn.kvRatio * bkv;
    }

    let kvGB = 0;
    let gradGB = 0;
    let optGB = 0;
    let actGB = 0;
    let loraParamsB = 0;

    if (s.mode === "infer") {
      kvGB = (kvBytesPerTok * seq * batch) / 1e9;
      // 推理临时激活缓冲区 (按 chunked prefill 4096 上限估算工作区)
      const chunkTok = Math.min(seq, 4096);
      actGB = Math.max(1.2, (batch * chunkTok * d * 12) / 1e9);
    } else if (s.mode === "lora") {
      // 7 个常见线性投影层 (q,k,v,o,gate,up,down), 每层约 2 * d * rank 参数
      const r = Math.max(4, Number(s.loraRank) || 16);
      loraParamsB = (7 * L * 2 * d * r) / 1e9;
      const optSpec = OPT_META[s.optimizer] || OPT_META.adamw_fp32;
      gradGB = loraParamsB * optSpec.gradBytes;
      optGB = loraParamsB * optSpec.optBytes;
      // 训练激活值 (FlashAttention-2/3 基准：无重计算 ~34*L*B*S*d，开启重计算 ~(2*L + 34)*B*S*d)
      const moeActFactor = s.isMoe ? 1.25 : 1.0;
      actGB = s.gradCkpt
        ? (((2 * L + 34) * batch * seq * d * moeActFactor) / 1e9)
        : ((34 * L * batch * seq * d * moeActFactor) / 1e9);
    } else {
      // 全参数微调 / 预训练 (ZeRO-3 / FSDP 集群总显存口径)
      const optSpec = OPT_META[s.optimizer] || OPT_META.adamw_fp32;
      gradGB = totalB * optSpec.gradBytes;
      optGB = totalB * optSpec.optBytes;
      const moeActFactor = s.isMoe ? 1.35 : 1.0;
      actGB = s.gradCkpt
        ? (((2 * L + 34) * batch * seq * d * moeActFactor) / 1e9)
        : ((34 * L * batch * seq * d * moeActFactor) / 1e9);
    }

    const baseSum = weightsGB + kvGB + gradGB + optGB + actGB;
    const overheadGB = Math.max(1.5, baseSum * ohRatio);
    const totalGB = baseSum + overheadGB;

    return {
      totalB,
      activeB,
      layers: L,
      hidden: d,
      weightsGB,
      kvGB,
      gradGB,
      optGB,
      actGB,
      overheadGB,
      totalGB,
      kvBytesPerTok,
      kvPerReqGB: (kvBytesPerTok * seq) / 1e9,
      loraParamsB,
      bw,
      bkv,
    };
  }

  function filterByScope(vendorKey) {
    const v = VENDORS[vendorKey];
    if (!v) return false;
    const sc = calcState.vendorScope;
    if (sc === "all") return true;
    if (sc === "cn") return v.origin === "cn";
    return v.group === sc;
  }

  function getCardPrecisionInfo(g, precKey) {
    const c = g.compute;
    if (precKey === "fp4") {
      if (c.fp4 != null) return { native: true, tflops: c.fp4, label: "FP4 原生" };
      if (c.fp8 != null) return { native: false, tflops: c.fp8, label: "无原生 FP4 (按 FP8/反量化)" };
      return { native: false, tflops: c.bf16 ?? c.fp16, label: "无原生 FP4 (按 W4A16 反量化)" };
    }
    if (precKey === "fp8") {
      if (c.fp8 != null) return { native: true, tflops: c.fp8, label: "FP8 原生" };
      if (c.int8 != null) return { native: false, tflops: c.bf16 ?? c.fp16, label: "无原生 FP8 (可用 INT8/W8A16)" };
      return { native: false, tflops: c.bf16 ?? c.fp16, label: "无原生 FP8 (需 W8A16)" };
    }
    if (precKey === "bf16") {
      if (c.bf16 != null) return { native: true, tflops: c.bf16, label: "BF16 原生" };
      return { native: false, tflops: c.fp16, label: "仅 FP16" };
    }
    return { native: c.fp32 != null, tflops: c.fp32 ?? c.bf16 ?? c.fp16, label: "FP32" };
  }

  function describeTopology(cards, g, mode) {
    const hasHighSpeedIc = g.ic.nvlink != null && g.ic.nvlink >= 180;
    if (cards === 1) return "单卡直跑 (零跨卡通信)";
    if (cards <= 4) {
      return hasHighSpeedIc
        ? `${cards} 卡单机 TP${cards} (${g.ic.nvlinkGen || "高速互联"})`
        : `${cards} 卡 PCIe 单机 (TP${cards} / PP${cards})`;
    }
    if (cards === 8) {
      return hasHighSpeedIc
        ? (mode === "train" ? "单台 8 卡标准节点 (TP8 / FSDP)" : "单台 8 卡标准节点 (TP8)")
        : "单台 8 卡 PCIe 服务器 (建议 PP/分组 TP)";
    }
    const nodes = Math.ceil(cards / 8);
    if (mode === "train") {
      return `${nodes} 台 8 卡节点 (${cards} 卡 · 3D 并行 / ZeRO-3)`;
    }
    return calcState.isMoe
      ? `${nodes} 台 8 卡节点 (${cards} 卡 · EP + TP / PD 分离)`
      : `${nodes} 台 8 卡节点 (${cards} 卡 · TP8 × PP${nodes})`;
  }

  function buildGpuRecommendations(est) {
    const list = GPUS.filter(g => {
      if (!filterByScope(g.vendor)) return false;
      if (calcState.hideFuture && g.future) return false;
      if (!calcState.includeConsumer && g.cat === "consumer") return false;
      // 过滤掉明显过小导致需要 > 256 卡的边缘小卡（除非结果极少）
      const raw = Math.ceil(est.totalGB / g.mem.size);
      if (raw > 256) return false;
      // 跳过超级芯片双卡模组 gb200 (在系统区展示更准确)，仅保留标准单卡口径
      if (g.id === "gb200") return false;
      return true;
    });

    const scored = list.map(g => {
      const rawCards = Math.ceil(est.totalGB / g.mem.size);
      const cards = snapCardCount(rawCards);
      const totalMemGB = cards * g.mem.size;
      const utilPct = Math.min(100, (est.totalGB / totalMemGB) * 100);
      const precInfo = getCardPrecisionInfo(g, calcState.weightPrec);
      const totalBwGBs = cards * g.mem.bw;
      const totalTflops = precInfo.tflops ? precInfo.tflops * cards : null;
      const totalPowerW = g.tdp ? g.tdp * cards : null;
      const hasHighSpeedIc = g.ic.nvlink != null && g.ic.nvlink >= 180;

      // 估算单请求 Decode 理论带宽上限 (tok/s)
      let decodeTps = null;
      if (calcState.mode === "infer") {
        const eff = cards === 1 ? 0.72 : (cards <= 8 ? (hasHighSpeedIc ? 0.62 : 0.44) : (hasHighSpeedIc ? 0.52 : 0.35));
        const bytesPerStepGB = est.activeB * est.bw + est.kvPerReqGB;
        decodeTps = (totalBwGBs * eff) / Math.max(0.5, bytesPerStepGB);
      }

      // 综合推荐评分 (偏好卡数少、原生精度匹配、显存利用率合理、高带宽、有高速互联)
      let score = 0;
      score -= Math.log2(cards) * 28;
      if (precInfo.native) score += 22;
      if (utilPct >= 45 && utilPct <= 88) score += 12;
      else if (utilPct > 92) score -= 5;
      if (cards > 1 && hasHighSpeedIc) score += 16;
      if (cards > 1 && !hasHighSpeedIc) score -= 14;
      score += Math.min(20, Math.log10(Math.max(100, totalBwGBs)) * 5);
      if (g.future) score -= 50;
      if (calcState.mode === "train" && g.cat === "consumer") score -= 18;
      if (calcState.mode === "infer" && g.cat === "infer" && cards <= 8) score += 6;

      return {
        g,
        cards,
        totalMemGB,
        utilPct,
        precInfo,
        totalBwGBs,
        totalTflops,
        totalPowerW,
        decodeTps,
        hasHighSpeedIc,
        topology: describeTopology(cards, g, calcState.mode),
        score,
      };
    });

    if (calcState.gpuSort === "cards") {
      scored.sort((a, b) => (a.cards - b.cards) || (b.totalBwGBs - a.totalBwGBs));
    } else if (calcState.gpuSort === "decode") {
      scored.sort((a, b) => ((b.decodeTps ?? b.totalBwGBs) - (a.decodeTps ?? a.totalBwGBs)));
    } else if (calcState.gpuSort === "compute") {
      scored.sort((a, b) => ((b.totalTflops ?? -1) - (a.totalTflops ?? -1)));
    } else if (calcState.gpuSort === "power") {
      scored.sort((a, b) => ((a.totalPowerW ?? Infinity) - (b.totalPowerW ?? Infinity)));
    } else {
      scored.sort((a, b) => b.score - a.score);
    }

    return scored;
  }

  function buildSystemRecommendations(est) {
    const list = SYSTEMS.filter(s => {
      if (!filterByScope(s.vendor)) return false;
      if (calcState.hideFuture && s.future) return false;
      return s.metrics && s.metrics.hbmTB > 0;
    });

    const scored = list.map(s => {
      const sysMemGB = s.metrics.hbmTB * 1000;
      const sysCount = Math.max(1, Math.ceil(est.totalGB / sysMemGB));
      const totalMemGB = sysCount * sysMemGB;
      const utilPct = Math.min(100, (est.totalGB / totalMemGB) * 100);
      const replicas = sysCount === 1 ? Math.floor(sysMemGB / est.totalGB) : 0;

      // 匹配适合的工程定位评分：不给 8B 模型把 15488 卡放第一位，也不给 1T 模型把 8 卡小机放第一位
      let fitScore = 0;
      if (sysCount === 1) {
        if (utilPct >= 15 && utilPct <= 88) fitScore += 45;
        else if (utilPct > 88) fitScore += 32;
        else if (utilPct >= 3) fitScore += 22;
        else fitScore += 6; // 明显大材小用
      } else {
        fitScore += Math.max(0, 26 - Math.log2(sysCount) * 10);
      }
      if (s.supernode && est.totalGB >= 500) fitScore += 18;
      if (!s.supernode && est.totalGB < 500) fitScore += 14;
      if (s.future) fitScore -= 16;

      // 精度支持判定
      let precBadge = "支持主流精度";
      let precOk = true;
      if (calcState.weightPrec === "fp4" && s.compute.fp4 == null) {
        precBadge = "无原生 FP4 (可用 FP8/BF16)";
        precOk = false;
      } else if (calcState.weightPrec === "fp8" && s.compute.fp8 == null) {
        precBadge = "无原生 FP8 (BF16 承载)";
        precOk = false;
      } else if (calcState.weightPrec === "fp4") {
        precBadge = `原生 FP4 (${fmtSysPF(s.compute.fp4 * sysCount)})`;
      } else if (calcState.weightPrec === "fp8") {
        precBadge = `原生 FP8 (${fmtSysPF(s.compute.fp8 * sysCount)})`;
      } else if (s.compute.bf16 != null) {
        precBadge = `BF16 (${fmtSysPF(s.compute.bf16 * sysCount)})`;
      }

      let fitLabel;
      if (sysCount === 1) {
        if (utilPct >= 30) fitLabel = "单套高契合部署";
        else if (replicas >= 4) fitLabel = `单套富余 (可跑 ${replicas} 副本 / PD 分离)`;
        else fitLabel = `单套充裕 (可跑 ${Math.max(1, replicas)} 副本)`;
      } else {
        fitLabel = `需 ${sysCount} 套互联部署`;
      }

      return { s, sysMemGB, sysCount, totalMemGB, utilPct, replicas, fitScore, precBadge, precOk, fitLabel };
    });

    scored.sort((a, b) => (b.fitScore - a.fitScore) || (a.sysCount - b.sysCount));
    return scored;
  }

  function renderPresetBar() {
    const el = document.getElementById("calc-presets");
    if (!el) return;
    el.innerHTML = `<span class="preset-lbl">🎯 主流模型一键填入：</span>` + MODEL_PRESETS.map(p =>
      `<button class="preset-btn calc${calcState.presetId === p.id ? " on" : ""}" data-preset="${p.id}" title="${p.desc}">${p.label} <span style="opacity:.7;font-size:11px">(${p.tag})</span></button>`
    ).join("");

    el.querySelectorAll("[data-preset]").forEach(btn => {
      btn.addEventListener("click", () => {
        const p = MODEL_PRESETS.find(x => x.id === btn.dataset.preset);
        if (!p) return;
        calcState.presetId = p.id;
        calcState.totalB = p.totalB;
        calcState.activeB = p.activeB;
        calcState.isMoe = p.isMoe;
        calcState.layers = p.layers;
        calcState.hidden = p.hidden;
        calcState.customArch = true;
        calcState.attn = p.attn;
        calcState.weightPrec = p.weightPrec;
        calcState.kvPrec = p.kvPrec;
        calcState.seqLen = p.seqLen;
        calcState.batch = p.batch;
        syncControlsFromState();
        updateAll();
      });
    });
  }

  function syncControlsFromState() {
    const setVal = (id, val) => { const e = document.getElementById(id); if (e) e.value = val; };
    setVal("inp-total-b", calcState.totalB);
    setVal("rng-total-b", Math.min(1000, calcState.totalB));
    setVal("inp-active-b", calcState.activeB);
    setVal("inp-layers", calcState.layers);
    setVal("inp-hidden", calcState.hidden);
    setVal("sel-attn", calcState.attn);
    setVal("sel-seq", calcState.seqLen);
    setVal("inp-batch", calcState.batch);
    setVal("rng-overhead", calcState.overheadPct);
    setVal("sel-lora-rank", calcState.loraRank);
    setVal("sel-optimizer", calcState.optimizer);

    document.querySelectorAll(".calc-mode-btn").forEach(b =>
      b.classList.toggle("on", b.dataset.mode === calcState.mode)
    );
    document.querySelectorAll("[data-arch-type]").forEach(b =>
      b.classList.toggle("on", (b.dataset.archType === "moe") === calcState.isMoe)
    );
    document.querySelectorAll("[data-wprec]").forEach(b =>
      b.classList.toggle("on", b.dataset.wprec === calcState.weightPrec)
    );
    document.querySelectorAll("[data-kvprec]").forEach(b =>
      b.classList.toggle("on", b.dataset.kvprec === calcState.kvPrec)
    );
    const ckptEl = document.getElementById("chk-grad-ckpt");
    if (ckptEl) ckptEl.checked = calcState.gradCkpt;

    const moeBox = document.getElementById("field-moe-active");
    if (moeBox) moeBox.style.display = calcState.isMoe ? "block" : "none";

    const inferBox = document.getElementById("group-infer-opts");
    const trainBox = document.getElementById("group-train-opts");
    const loraBox = document.getElementById("field-lora-rank");
    if (inferBox) inferBox.style.display = calcState.mode === "infer" ? "block" : "none";
    if (trainBox) trainBox.style.display = calcState.mode !== "infer" ? "block" : "none";
    if (loraBox) loraBox.style.display = calcState.mode === "lora" ? "block" : "none";

    const batchLbl = document.getElementById("lbl-batch-title");
    if (batchLbl) {
      batchLbl.textContent = calcState.mode === "infer" ? "并发请求数 (Batch Size)" : "单步微批次 (Micro-Batch)";
    }

    document.querySelectorAll("#calc-presets [data-preset]").forEach(b => {
      b.style.borderColor = b.dataset.preset === calcState.presetId ? "var(--calc)" : "";
      b.style.background = b.dataset.preset === calcState.presetId ? "var(--calc-soft)" : "";
      b.style.color = b.dataset.preset === calcState.presetId ? "var(--calc-dark)" : "";
    });
  }

  function renderSummary(est) {
    const lblOh = document.getElementById("lbl-overhead-val");
    if (lblOh) lblOh.textContent = `${calcState.overheadPct}%`;
    const lblTotal = document.getElementById("lbl-total-b-val");
    if (lblTotal) lblTotal.textContent = `${est.totalB} B`;
    const lblGeom = document.getElementById("lbl-geom-val");
    if (lblGeom) lblGeom.textContent = `${est.layers} 层 · d=${est.hidden}`;

    // KPI 4 格
    const kpiEl = document.getElementById("calc-kpis");
    const thirdTitle = calcState.mode === "infer" ? "KV Cache 显存" : "优化器 + 梯度显存";
    const thirdVal = calcState.mode === "infer" ? est.kvGB : (est.optGB + est.gradGB);
    const thirdSub = calcState.mode === "infer"
      ? `${(est.kvBytesPerTok / 1024).toFixed(1)} KB/tok · 单路 ${fmtGB(est.kvPerReqGB)}`
      : (calcState.mode === "lora"
        ? `LoRA 可训 ${(est.loraParamsB * 1000).toFixed(1)}M 参`
        : `梯度 ${fmtGB(est.gradGB)} + 优化器 ${fmtGB(est.optGB)}`);

    kpiEl.innerHTML = `
      <div class="calc-kpi primary">
        <div class="k-lbl">总显存需求（含 ${calcState.overheadPct}% 冗余）</div>
        <div class="k-num">${fmtGB(est.totalGB)}</div>
        <div class="k-sub">${calcState.isMoe ? `MoE 总参 ${est.totalB}B / 激活 ${est.activeB}B` : `Dense ${est.totalB}B`} · ${PREC_META[calcState.weightPrec].label}</div>
      </div>
      <div class="calc-kpi">
        <div class="k-lbl">模型权重显存</div>
        <div class="k-num">${fmtGB(est.weightsGB)}</div>
        <div class="k-sub">占总显存 ${((est.weightsGB / est.totalGB) * 100).toFixed(1)}%</div>
      </div>
      <div class="calc-kpi">
        <div class="k-lbl">${thirdTitle}</div>
        <div class="k-num">${fmtGB(thirdVal)}</div>
        <div class="k-sub">${thirdSub}</div>
      </div>
      <div class="calc-kpi">
        <div class="k-lbl">激活值 + 框架冗余</div>
        <div class="k-num">${fmtGB(est.actGB + est.overheadGB)}</div>
        <div class="k-sub">激活 ${fmtGB(est.actGB)} · 冗余 ${fmtGB(est.overheadGB)}</div>
      </div>
    `;

    // 堆叠占比条
    const segs = [
      { key: "weights",  cls: "s-weights",  color: "#4c7a00", label: "权重",       val: est.weightsGB },
      { key: "kv",       cls: "s-kv",       color: "#0f766e", label: "KV Cache",   val: est.kvGB },
      { key: "grad",     cls: "s-grad",     color: "#2b59c3", label: "梯度",       val: est.gradGB },
      { key: "opt",      cls: "s-opt",      color: "#cf0a2c", label: "优化器状态", val: est.optGB },
      { key: "act",      cls: "s-act",      color: "#b45309", label: "激活值",     val: est.actGB },
      { key: "overhead", cls: "s-overhead", color: "#78766e", label: "框架/碎片",  val: est.overheadGB },
    ].filter(x => x.val > 0.001);

    const barEl = document.getElementById("vram-bar");
    const legEl = document.getElementById("vram-legend");
    barEl.innerHTML = segs.map(x => {
      const pct = (x.val / est.totalGB) * 100;
      const txt = pct >= 10 ? `${x.label} ${pct.toFixed(0)}%` : "";
      return `<div class="vram-seg ${x.cls}" style="width:${pct.toFixed(2)}%" title="${x.label}: ${fmtGB(x.val)} (${pct.toFixed(1)}%)">${txt}</div>`;
    }).join("");

    legEl.innerHTML = segs.map(x => {
      const pct = (x.val / est.totalGB) * 100;
      return `<span class="vl-item"><span class="vl-dot" style="background:${x.color}"></span>${x.label}: <b>${fmtGB(x.val)}</b> (${pct.toFixed(1)}%)</span>`;
    }).join("");

    // 透明公式说明
    const fEl = document.getElementById("calc-formula");
    const attnLabel = (ATTN_META[calcState.attn] || ATTN_META.gqa8).label;
    if (calcState.mode === "infer") {
      fEl.innerHTML = `
        <b>推理估算口径：</b>
        权重 = <code>${est.totalB}B × ${est.bw}B = ${fmtGB(est.weightsGB)}</code>；
        KV Cache (${attnLabel}, ${est.layers}层, d=${est.hidden}, ${PREC_META[calcState.kvPrec].label}) = <code>${(est.kvBytesPerTok / 1024).toFixed(1)} KB/tok × ${calcState.seqLen} × B=${calcState.batch} = ${fmtGB(est.kvGB)}</code>；
        临时激活 + ${calcState.overheadPct}% 碎片/CUDA Graph 冗余 = <code>${fmtGB(est.actGB + est.overheadGB)}</code>。
        ${calcState.isMoe ? `<br><b>MoE 说明：</b>显存权重按总参数量 <code>${est.totalB}B</code> 占用，但每 token Decode 带宽读写仅需加载激活参数 <code>${est.activeB}B</code> 权重 + KV Cache。` : ""}
      `;
    } else if (calcState.mode === "lora") {
      fEl.innerHTML = `
        <b>LoRA / QLoRA 微调口径：</b>
        冻结底座权重 = <code>${est.totalB}B × ${est.bw}B = ${fmtGB(est.weightsGB)}</code>；
        可训练 LoRA 适配器 (rank=${calcState.loraRank}, 7 投影层) ≈ <code>${(est.loraParamsB * 1000).toFixed(1)}M 参数</code>，对应梯度+优化器仅 <code>${fmtGB(est.gradGB + est.optGB)}</code>；
        激活值 (${calcState.gradCkpt ? "已开梯度检查点" : "未开检查点"}, FlashAttention 基准) = <code>${fmtGB(est.actGB)}</code>。
      `;
    } else {
      const optSpec = OPT_META[calcState.optimizer] || OPT_META.adamw_fp32;
      fEl.innerHTML = `
        <b>全参数训练口径 (ZeRO-3 / FSDP 集群总显存)：</b>
        权重 <code>${est.bw}B/参</code> + 梯度 <code>${optSpec.gradBytes}B/参</code> + 优化器 <code>${optSpec.optBytes}B/参</code> = <code>${(est.bw + optSpec.gradBytes + optSpec.optBytes).toFixed(1)}B/参 × ${est.totalB}B = ${fmtGB(est.weightsGB + est.gradGB + est.optGB)}</code>；
        激活值 (${calcState.gradCkpt ? "开启梯度检查点" : "关闭检查点"}, B=${calcState.batch}, S=${calcState.seqLen}) = <code>${fmtGB(est.actGB)}</code>；多卡建议采用 <code>ZeRO-3 / FSDP + TP/PP/EP</code> 分布式切分。
      `;
    }
  }

  function renderRecommendations(est) {
    const gpuRecs = buildGpuRecommendations(est);
    const sysRecs = buildSystemRecommendations(est);

    const tabGpus = document.getElementById("tab-rec-gpus");
    const tabSys = document.getElementById("tab-rec-sys");
    if (tabGpus) tabGpus.textContent = `单卡 / 多卡服务器推荐 (${gpuRecs.length})`;
    if (tabSys) tabSys.textContent = `整机 / 超节点推荐 (${sysRecs.length})`;

    const gpuWrap = document.getElementById("rec-gpus-panel");
    const sysWrap = document.getElementById("rec-sys-panel");
    const sortEl = document.getElementById("sel-gpu-sort");
    const consEl = document.getElementById("chip-inc-consumer");
    if (gpuWrap) gpuWrap.style.display = calcState.recTab === "gpus" ? "block" : "none";
    if (sysWrap) sysWrap.style.display = calcState.recTab === "systems" ? "block" : "none";
    if (sortEl) sortEl.style.display = calcState.recTab === "gpus" ? "" : "none";
    if (consEl) consEl.style.display = calcState.recTab === "gpus" ? "" : "none";

    // 1. 渲染单卡/多卡推荐
    const gpuGrid = document.getElementById("rec-gpu-grid");
    if (gpuGrid) {
      if (!gpuRecs.length) {
        gpuGrid.innerHTML = `<p style="color:var(--text-faint);font-size:13px">当前筛选条件下暂无满足的单卡方案，建议放宽阵营筛选或切换到「整机 / 超节点推荐」。</p>`;
      } else {
        const minCards = Math.min(...gpuRecs.map(r => r.cards));
        const maxDecode = Math.max(...gpuRecs.map(r => r.decodeTps ?? 0));

        gpuGrid.innerHTML = gpuRecs.slice(0, 18).map(r => {
          const g = r.g;
          const vg = getVGroup(g.vendor);
          const isPicked = state.compare.has(g.id);
          const badges = [];
          if (r.cards === minCards) badges.push(`<span class="rec-badge ok">最省卡数</span>`);
          if (calcState.mode === "infer" && r.decodeTps && r.decodeTps >= maxDecode * 0.88) {
            badges.push(`<span class="rec-badge info">高带宽 Decode 优选</span>`);
          }
          badges.push(`<span class="rec-badge ${r.precInfo.native ? "ok" : "warn"}">${r.precInfo.label}</span>`);
          if (g.future) badges.push(`<span class="tag future">路线图</span>`);
          if (g.china) badges.push(`<span class="tag china">中国特供</span>`);

          const powerStr = r.totalPowerW ? (r.totalPowerW >= 1000 ? `${(r.totalPowerW / 1000).toFixed(1)} kW` : `${r.totalPowerW} W`) : "-";
          const tflopsStr = r.totalTflops
            ? (r.totalTflops >= 1000 ? `${(r.totalTflops / 1000).toFixed(1)} PF` : `${Math.round(r.totalTflops)} TF`)
            : "-";
          const decodeStr = r.decodeTps
            ? `~${r.decodeTps >= 100 ? Math.round(r.decodeTps) : r.decodeTps.toFixed(1)} tok/s`
            : "-";

          return `
            <div class="rec-card" data-vgroup="${vg}">
              <div class="rc-top">
                <div>
                  <div class="rc-title">${g.name}</div>
                  <div style="margin-top:4px;display:flex;gap:5px;flex-wrap:wrap;align-items:center">${vendorTag(g.vendor)} ${archTag(g)}</div>
                </div>
                <div class="rc-count">${r.cards} 卡</div>
              </div>
              <div class="rc-badges">${badges.join("")}</div>
              <div class="rec-util">
                <div class="rec-util-lbl">
                  <span>显存占用 ${fmtGB(est.totalGB)} / ${fmtGB(r.totalMemGB)}</span>
                  <b>${r.utilPct.toFixed(1)}%</b>
                </div>
                <div class="rec-util-track"><div class="rec-util-fill" style="width:${Math.max(4, r.utilPct).toFixed(1)}%"></div></div>
              </div>
              <div class="rec-metrics">
                <div><span class="k">单卡显存</span><span class="v">${g.mem.size}GB ${g.mem.type}</span></div>
                <div><span class="k">聚合带宽</span><span class="v">${r.totalBwGBs >= 1000 ? (r.totalBwGBs / 1000).toFixed(1) + " TB/s" : r.totalBwGBs + " GB/s"}</span></div>
                <div><span class="k">总算力(${PREC_META[calcState.weightPrec].label})</span><span class="v">${tflopsStr}</span></div>
                <div><span class="k">${calcState.mode === "infer" ? "单路Decode上限" : "估算总功耗"}</span><span class="v">${calcState.mode === "infer" ? decodeStr : powerStr}</span></div>
                ${calcState.mode === "infer" ? `<div><span class="k">估算总功耗</span><span class="v">${powerStr}</span></div><div><span class="k">卡间互联</span><span class="v">${g.ic.nvlink ? fmtNum(g.ic.nvlink) + " GB/s" : "PCIe"}</span></div>` : `<div><span class="k">卡间互联</span><span class="v">${g.ic.nvlink ? fmtNum(g.ic.nvlink) + " GB/s" : "PCIe"}</span></div><div><span class="k">形态</span><span class="v">${g.form.split(" ")[0]}</span></div>`}
              </div>
              <div class="rec-foot">
                <span>${r.topology}</span>
                <button class="rec-pick-btn${isPicked ? " picked" : ""}" data-rec-gpu="${g.id}">${isPicked ? "✓ 已加对比" : "+ 加入对比"}</button>
              </div>
            </div>
          `;
        }).join("");

        gpuGrid.querySelectorAll("[data-rec-gpu]").forEach(btn => {
          btn.addEventListener("click", () => {
            const id = btn.dataset.recGpu;
            if (state.compare.has(id)) state.compare.delete(id);
            else state.compare.add(id);
            renderCompareBar();
            renderRecommendations(computeEstimate());
          });
        });
      }
    }

    // 2. 渲染整机/超节点推荐
    const sysGrid = document.getElementById("rec-sys-grid");
    if (sysGrid) {
      if (!sysRecs.length) {
        sysGrid.innerHTML = `<p style="color:var(--text-faint);font-size:13px">当前筛选条件下暂无匹配的整机或超节点系统。</p>`;
      } else {
        sysGrid.innerHTML = sysRecs.map(r => {
          const s = r.s;
          const vg = getVGroup(s.vendor);
          const isPicked = state.sysCompare.has(s.id);
          const totalBwTBs = s.metrics.memBwTBs ? s.metrics.memBwTBs * r.sysCount : null;
          const totalChips = s.metrics.chips ? s.metrics.chips * r.sysCount : null;
          return `
            <div class="rec-card" data-vgroup="${vg}">
              <div class="rc-top">
                <div>
                  <div class="rc-title">${s.name}</div>
                  <div style="margin-top:4px;display:flex;gap:5px;flex-wrap:wrap;align-items:center">${vendorTag(s.vendor)}${sysExtraTags(s)}</div>
                </div>
                <div class="rc-count">${r.sysCount} 套</div>
              </div>
              <div class="rc-badges">
                <span class="rec-badge ${r.sysCount === 1 ? "ok" : "info"}">${r.fitLabel}</span>
                <span class="rec-badge ${r.precOk ? "ok" : "warn"}">${r.precBadge}</span>
              </div>
              <div class="rec-util">
                <div class="rec-util-lbl">
                  <span>显存占用 ${fmtGB(est.totalGB)} / ${fmtGB(r.totalMemGB)}</span>
                  <b>${r.utilPct < 0.1 ? "<0.1" : r.utilPct.toFixed(1)}%</b>
                </div>
                <div class="rec-util-track"><div class="rec-util-fill" style="width:${Math.max(3, r.utilPct).toFixed(1)}%"></div></div>
              </div>
              <div class="rec-metrics">
                <div><span class="k">总芯片规模</span><span class="v">${totalChips ? totalChips.toLocaleString("zh-CN") + " 颗" : "-"}</span></div>
                <div><span class="k">聚合显存带宽</span><span class="v">${totalBwTBs ? fmtSysNum(totalBwTBs, "TB/s") + (totalBwTBs >= 1000 ? "" : " TB/s") : "-"}</span></div>
                <div><span class="k">超节点互联</span><span class="v">${s.metrics.scaleUpTBs ? fmtSysNum(s.metrics.scaleUpTBs, "TB/s") + (s.metrics.scaleUpTBs >= 1000 ? "" : " TB/s") : "-"}</span></div>
                <div><span class="k">单套功耗</span><span class="v">${s.power.length > 14 ? (s.metrics.powerKW ? s.metrics.powerKW + " kW" : "多兆瓦/机柜") : s.power}</span></div>
              </div>
              <div class="rec-foot">
                <span>${s.form}</span>
                <button class="rec-pick-btn${isPicked ? " picked" : ""}" data-rec-sys="${s.id}">${isPicked ? "✓ 已加对比" : "+ 对比系统"}</button>
              </div>
            </div>
          `;
        }).join("");

        sysGrid.querySelectorAll("[data-rec-sys]").forEach(btn => {
          btn.addEventListener("click", () => {
            const id = btn.dataset.recSys;
            if (state.sysCompare.has(id)) state.sysCompare.delete(id);
            else state.sysCompare.add(id);
            renderSysCompareBar();
            renderRecommendations(computeEstimate());
          });
        });
      }
    }
  }

  function updateAll() {
    const est = computeEstimate();
    if (!calcState.customArch) {
      const inpL = document.getElementById("inp-layers");
      const inpH = document.getElementById("inp-hidden");
      if (inpL) inpL.value = est.layers;
      if (inpH) inpH.value = est.hidden;
    }
    renderSummary(est);
    renderRecommendations(est);
  }

  function bindEvents() {
    // 模式切换
    document.querySelectorAll(".calc-mode-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        calcState.mode = btn.dataset.mode;
        if (calcState.mode === "train" && (calcState.weightPrec === "fp4" || calcState.weightPrec === "fp8")) {
          calcState.weightPrec = "bf16";
          calcState.batch = Math.min(calcState.batch, 4);
          calcState.seqLen = Math.min(calcState.seqLen, 8192);
        } else if (calcState.mode === "lora") {
          calcState.batch = Math.min(calcState.batch, 4);
          calcState.seqLen = Math.min(calcState.seqLen, 8192);
        }
        syncControlsFromState();
        updateAll();
      });
    });

    // Dense / MoE
    document.querySelectorAll("[data-arch-type]").forEach(btn => {
      btn.addEventListener("click", () => {
        calcState.isMoe = btn.dataset.archType === "moe";
        calcState.presetId = null;
        if (calcState.isMoe && calcState.activeB >= calcState.totalB) {
          calcState.activeB = Math.max(1, Math.round(calcState.totalB * 0.1 * 10) / 10);
        }
        syncControlsFromState();
        updateAll();
      });
    });

    // 总参数量输入与滑块联动
    const inpTotal = document.getElementById("inp-total-b");
    const rngTotal = document.getElementById("rng-total-b");
    if (inpTotal) {
      inpTotal.addEventListener("input", () => {
        calcState.totalB = Math.max(0.5, parseFloat(inpTotal.value) || 0.5);
        calcState.presetId = null;
        calcState.customArch = false;
        if (rngTotal) rngTotal.value = Math.min(1000, calcState.totalB);
        syncControlsFromState();
        updateAll();
      });
    }
    if (rngTotal) {
      rngTotal.addEventListener("input", () => {
        calcState.totalB = parseFloat(rngTotal.value) || 7;
        calcState.presetId = null;
        calcState.customArch = false;
        if (inpTotal) inpTotal.value = calcState.totalB;
        syncControlsFromState();
        updateAll();
      });
    }

    const inpActive = document.getElementById("inp-active-b");
    if (inpActive) {
      inpActive.addEventListener("input", () => {
        calcState.activeB = Math.max(0.5, parseFloat(inpActive.value) || 1);
        calcState.presetId = null;
        updateAll();
      });
    }

    const inpLayers = document.getElementById("inp-layers");
    if (inpLayers) {
      inpLayers.addEventListener("input", () => {
        calcState.layers = Math.max(1, parseInt(inpLayers.value, 10) || 32);
        calcState.customArch = true;
        calcState.presetId = null;
        updateAll();
      });
    }
    const inpHidden = document.getElementById("inp-hidden");
    if (inpHidden) {
      inpHidden.addEventListener("input", () => {
        calcState.hidden = Math.max(256, parseInt(inpHidden.value, 10) || 4096);
        calcState.customArch = true;
        calcState.presetId = null;
        updateAll();
      });
    }

    document.querySelectorAll("[data-wprec]").forEach(btn => {
      btn.addEventListener("click", () => {
        calcState.weightPrec = btn.dataset.wprec;
        syncControlsFromState();
        updateAll();
      });
    });

    document.querySelectorAll("[data-kvprec]").forEach(btn => {
      btn.addEventListener("click", () => {
        calcState.kvPrec = btn.dataset.kvprec;
        syncControlsFromState();
        updateAll();
      });
    });

    const selAttn = document.getElementById("sel-attn");
    if (selAttn) selAttn.addEventListener("change", () => { calcState.attn = selAttn.value; updateAll(); });

    const selSeq = document.getElementById("sel-seq");
    if (selSeq) selSeq.addEventListener("change", () => { calcState.seqLen = parseInt(selSeq.value, 10); updateAll(); });

    const inpBatch = document.getElementById("inp-batch");
    if (inpBatch) inpBatch.addEventListener("input", () => { calcState.batch = Math.max(1, parseInt(inpBatch.value, 10) || 1); updateAll(); });

    const rngOh = document.getElementById("rng-overhead");
    if (rngOh) rngOh.addEventListener("input", () => { calcState.overheadPct = parseInt(rngOh.value, 10) || 0; updateAll(); });

    const selLora = document.getElementById("sel-lora-rank");
    if (selLora) selLora.addEventListener("change", () => { calcState.loraRank = parseInt(selLora.value, 10); updateAll(); });

    const selOpt = document.getElementById("sel-optimizer");
    if (selOpt) selOpt.addEventListener("change", () => { calcState.optimizer = selOpt.value; updateAll(); });

    const chkCkpt = document.getElementById("chk-grad-ckpt");
    if (chkCkpt) chkCkpt.addEventListener("change", () => { calcState.gradCkpt = chkCkpt.checked; updateAll(); });

    // 推荐区筛选与排序
    document.querySelectorAll("[data-rec-scope]").forEach(ch => {
      ch.addEventListener("click", () => {
        document.querySelectorAll("[data-rec-scope]").forEach(c => c.classList.remove("on"));
        ch.classList.add("on");
        calcState.vendorScope = ch.dataset.recScope;
        updateAll();
      });
    });

    const chFuture = document.getElementById("chip-hide-future");
    if (chFuture) chFuture.addEventListener("click", () => {
      calcState.hideFuture = !calcState.hideFuture;
      chFuture.classList.toggle("on", calcState.hideFuture);
      updateAll();
    });

    const chCons = document.getElementById("chip-inc-consumer");
    if (chCons) chCons.addEventListener("click", () => {
      calcState.includeConsumer = !calcState.includeConsumer;
      chCons.classList.toggle("on", calcState.includeConsumer);
      updateAll();
    });

    const selSort = document.getElementById("sel-gpu-sort");
    if (selSort) selSort.addEventListener("change", () => { calcState.gpuSort = selSort.value; updateAll(); });

    document.querySelectorAll("[data-rec-tab]").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("[data-rec-tab]").forEach(b => b.classList.remove("on"));
        btn.classList.add("on");
        calcState.recTab = btn.dataset.recTab;
        updateAll();
      });
    });

    // 底部对比栏移除/清空时同步推荐卡片按钮状态
    ["cmp-bar", "sys-cmp-bar"].forEach(barId => {
      const bar = document.getElementById(barId);
      if (bar) {
        bar.addEventListener("click", () => {
          setTimeout(() => renderRecommendations(computeEstimate()), 0);
        });
      }
    });
  }

  window.initCalculator = function () {
    renderPresetBar();
    syncControlsFromState();
    bindEvents();
    updateAll();
  };
})();
