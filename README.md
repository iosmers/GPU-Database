<div align="center">

# ⬢ GPU-Database · NVIDIA AI GPU 参数速查

**面向 AI Infra / 大模型训练与推理工程师的开源 GPU 硬件参数数据库与交互式对比工具**

覆盖 **Volta → Rubin** 七代架构，收录数据中心训练卡、推理专用卡、中国特供卡、消费/工作站卡及机柜级超节点系统。

[![Live Demo](https://img.shields.io/badge/在线体验-gpu--database.netlify.app-76b900?style=for-the-badge&logo=netlify&logoColor=white)](https://gpu-database.netlify.app/)
[![Validate Data](https://img.shields.io/github/actions/workflow/status/iosmers/GPU-Database/validate.yml?branch=main&label=Data%20Validation&style=for-the-badge)](https://github.com/iosmers/GPU-Database/actions/workflows/validate.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue?style=for-the-badge)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen?style=for-the-badge)](CONTRIBUTING.md)

[在线可视化体验](https://gpu-database.netlify.app/) · [数据口径说明](#数据口径说明) · [本地运行](#本地预览与开发) · [参与贡献](#如何参与贡献) · [Roadmap](#roadmap--期待你的加入)

</div>

---

<div align="center">
  <a href="https://gpu-database.netlify.app/">
    <img src="docs/preview.png" alt="GPU-Database 在线可视化预览" width="900">
  </a>
</div>

## 项目简介

在做大模型训练/推理架构选型、算力预算评估或写技术文档时，常常需要在各种 PDF Datasheet、GTC 发布会 PPT 和零散博客之间反复翻找参数，而且不同来源的**稠密算力（Dense）**与**稀疏算力（2:4 Sparsity）**经常混用，极易对比出错。

**GPU-Database** 致力于提供一个**口径统一、查阅高效、开源共建**的 AI 硬件参数速查站：

- **覆盖全面**：目前收录 **32 款 GPU**、**7 代架构**（Volta / Turing / Ampere / Hopper / Ada Lovelace / Blackwell / Rubin）、**7 套整机与超节点系统**（DGX / HGX / GB200 NVL72 / Vera Rubin NVL144 / Rubin Ultra NVL576 等），并特别标注 **6 款中国特供型号**（A800 / H800 / H20 / L20 / L2 / B30A）与**未上市路线图型号**。
- **开箱即用**：纯原生 **HTML5 + CSS3 + Vanilla JS** 实现，**零构建、零外部框架依赖**，数据全部集中在单文件 [`assets/data.js`](assets/data.js)，阅读和参与贡献门槛极低。

---

## 核心功能

| 模块 | 说明 |
| :--- | :--- |
| **8 大专题视图** | 包含「总览对比」、按架构划分的 `Ampere` / `Hopper` / `Blackwell` / `Rubin` 专页，以及按场景划分的「推理专用卡」「整机/超节点」「消费/工作站」专页 |
| **多维检索与筛选** | 支持按型号、架构、显存类型（如 `HBM3e`）、定位备注实时搜索；支持架构标签、产品分类、「中国特供」多条件组合筛选 |
| **三态列排序 & 内联可视化** | 点击任意数值表头切换 `降序 → 升序 → 默认时序`；单元格内置开方比例横向进度条，即使跨度从 Volta 到 Rubin `100 PFLOPS` 依然清晰可读，并自动高亮当前列最大值 |
| **多卡横向对比面板** | 勾选任意 2 款及以上 GPU 即可唤起横向对比弹窗（支持 `Esc` 快速关闭），覆盖**制程、封装形态、各精度算力、显存容量/带宽、NVLink 代际/带宽、TDP、定位说明**共 19 项维度，自动高亮每行最优项 |
| **系统级演进视角** | 除单卡参数外，提供机柜级超节点（NVL72 / NVL144 / NVL576）的 NVLink 域、总显存、总带宽、网络与功耗演进对比 |

---

## 数据口径说明

为了保证不同代际和型号之间**公平可比**，本项目严格遵循以下数据规范：

1. **算力统一采用稠密值（Dense）**：FP64 / FP32 / TF32 / FP16 / BF16 / FP8 单位为 **TFLOPS**，INT8 / FP4 单位为 **TOPS**；启用 `2:4` 结构化稀疏（Structured Sparsity）时可在此基础上 **× 2**。表格中 `>= 10,000` 的数值会自动格式化为 `P`（PFLOPS / POPS）。
2. **带宽与功耗**：显存带宽与 NVLink 双向聚合带宽统一为 **GB/s**；TDP 统一为 **W**。
3. **空值约定**：硬件不支持或官方尚未公布的参数统一记为 `null`（前端展示为 `-`，排序时自动置底）。
4. **数据来源**：以 NVIDIA 官方 Datasheet、架构白皮书及 GTC 官方发布信息为准；对于 `future: true` 标记的未上市型号，参数将随官方更新持续校准。

---

## 项目结构

```text
GPU-Database/
├── index.html              # 总览对比页（核心统计 + 分类入口 + 全量交互对比表）
├── ampere.html             # Ampere 架构专页
├── hopper.html             # Hopper 架构专页
├── blackwell.html          # Blackwell 架构专页
├── rubin.html              # Rubin 架构专页
├── inference.html          # 推理专用卡专页（T4 → L4 / L40S → Rubin CPX）
├── systems.html            # 整机 / 超节点系统专页（DGX / HGX / NVL 机柜）
├── consumer.html           # 消费 / 工作站卡专页（RTX 4090 / 5090 / PRO 6000）
├── assets/
│   ├── data.js             # 核心数据集（ARCHS / CATS / GPUS / SYSTEMS）
│   ├── app.js              # 表格渲染、筛选、排序、横向对比与卡片渲染逻辑
│   └── style.css           # 全局样式与响应式布局
├── scripts/
│   └── validate-data.js    # 零依赖数据 Schema 校验脚本（CI 自动运行）
├── docs/
│   └── preview.png         # 站点视觉预览图
├── CONTRIBUTING.md         # 开源贡献指南
└── LICENSE                 # MIT 开源协议
```

---

## 本地预览与开发

本项目无需安装任何前端构建工具，克隆后即可直接本地预览：

```bash
git clone https://github.com/iosmers/GPU-Database.git
cd GPU-Database

# 任选一种方式启动本地静态服务器（也可直接用浏览器打开 index.html）
python3 -m http.server 8080
# 或
npx serve .
```

启动后在浏览器打开 `http://localhost:8080` 即可访问。

修改 `assets/data.js` 后，推荐运行零依赖校验脚本确认数据结构无误：

```bash
node scripts/validate-data.js
```

---

## 如何参与贡献

非常欢迎每一位对 **GPU 硬件、CUDA、LLM Infra、前端可视化** 感兴趣的朋友参与共建！哪怕只是修正一个参数误差、补充一条官方备注，都非常宝贵。详细步骤请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。

### 方式 1：提交数据勘误或新卡建议（无需写代码）

直接前往 [Issues](https://github.com/iosmers/GPU-Database/issues/new/choose) 选择对应模板提交：
- **数据新增 / 参数勘误**：发现某款 GPU / 整机系统的算力、显存、NVLink 或功耗数据有误，或希望补充某款未收录型号（请附上官方 Datasheet 或发布会来源链接）；
- **功能建议 / 可视化优化**：提出新的对比维度、图表视图或交互改进想法。

### 方式 2：提交 Pull Request（补充/更新硬件数据或功能）

所有硬件数据均位于 [`assets/data.js`](assets/data.js) 中。修改该文件后，首页统计数字、对比表格、筛选器、对比弹窗及各架构子页面都会**自动同步更新**。

#### 单卡数据示例（`GPUS` 数组）

```js
{
  id: "h100-sxm",           // 唯一标识符（小写短横线）
  name: "H100 SXM",         // 展示名称
  arch: "hopper",           // 架构 key，需存在于 ARCHS 中
  cat: "train",             // 分类 key：train | infer | consumer
  // future: true,          // 可选：未正式上市的路线图型号请加此字段
  release: "2022-09",       // 发布时间（如 "2022-09"、"2026-H2"）
  process: "TSMC 4N",       // 制程工艺与封装信息
  form: "SXM5",             // 物理形态（SXM5 / PCIe 双槽等）
  china: false,             // 是否为中国出口管制特供版本
  compute: {                // 统一填写 Dense（稠密）算力，不支持或未公布填 null
    fp64: 34, fp64tc: 67, fp32: 67, tf32: 494.5,
    fp16: 989.5, bf16: 989.5, fp8: 1979, fp4: null, int8: 1979
  },
  mem: { size: 80, type: "HBM3", bw: 3352 }, // 容量(GB) / 类型 / 带宽(GB/s)
  ic: { nvlink: 900, nvlinkGen: "NVLink 4", pcie: "PCIe 5.0" }, // 互联参数
  tdp: 700,                 // 功耗(W)，未公布填 null
  note: "首发 Transformer Engine (FP8)，ChatGPT 后大模型军备竞赛的核心硬件",
}
```

#### PR 提交流程

1. Fork 本仓库并创建分支（如 `feat/add-amd-mi355x` 或 `fix/h200-spec`）
2. 修改 `assets/data.js` 或前端代码，运行 `node scripts/validate-data.js` 确保校验通过，并在本地浏览器确认页面渲染与交互正常
3. 提交 Pull Request，并在 PR 描述中附上**官方 Datasheet / 白皮书 / 发布会来源链接**

---

## Roadmap & 期待你的加入

这个项目目前刚刚开源，还有很多很有意思的方向欢迎大家一起认领：

- [ ] **多厂商 AI 芯片扩展**：收录 AMD Instinct（MI300X / MI325X / MI355X）、华为昇腾（Ascend 910B / 910C）、Google TPU（v5p / v6e / Ironwood）、AWS Trainium / Intel Gaudi 等
- [ ] **交互式可视化图表**：增加算力 vs. 显存带宽散点图（Roofline 视角）、代际算力/能效演进趋势图
- [ ] **工程计算小工具**：支持按目标模型参数量（如 70B / 671B MoE）估算显存占用与推荐卡型，增加算力/瓦特能效比列
- [ ] **数据导出与分享**：支持将筛选结果导出为 JSON / CSV / Markdown 表格；支持通过 URL 参数分享多卡对比链接
- [ ] **体验优化**：支持暗黑模式（Dark Mode）、中英文双语切换（i18n）
- [ ] **新卡持续追踪**：跟进 B30A、Rubin（VR200 / CPX）、Rubin Ultra 等未上市型号的官方实测与定版参数

---

## 致谢与交流

- 如果这个项目对你的选型、学习或工作有帮助，欢迎点一个 **Star ⭐** 让更多人看到！
- 欢迎通过 [Issues](https://github.com/iosmers/GPU-Database/issues) 讨论硬件参数口径、架构演进或新功能想法。

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎自由使用、二次开发与分发；引用数据时欢迎注明出处。
