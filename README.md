<div align="center">

# ⬢ GPU-Database · AI 算力芯片与超节点参数速查

**面向 AI Infra / 大模型训练与推理工程师的开源多厂商 AI 硬件参数库与综合对比工具**

全面覆盖 **NVIDIA (Volta → Rubin)**、**海外多厂商（AMD Instinct MI300X/MI325X/MI350X/MI355X、Google TPU v5e/v5p/v6e/Ironwood、AWS Trainium 1/2/3、Intel Gaudi 2/3）**、**华为昇腾 (Ascend 910A → 910C → 950/960/970 与 Atlas 900/950/960E 超节点)** 及 **8 家国产主流 AI 芯片厂商**（寒武纪、海光、沐曦、摩尔线程、昆仑芯、壁仞、燧原、天数智芯），并内置 **大模型显存估算与单卡/超节点选型计算器**。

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

在做大模型训练/推理硬件选型、国产化替代评估、超节点集群规划或写技术文档时，常常需要在不同厂商的 PDF Datasheet、GTC / 华为全联接大会发布会 PPT 与零散研报之间反复核对，而且不同来源的**稠密算力（Dense）**与**稀疏算力（2:4 Sparsity）**、单柜与多柜超节点口径经常混用。

**GPU-Database** 致力于提供一个**口径统一、多厂商横向可比、开源共建**的 AI 硬件与超节点参数速查站：

- **覆盖全面**：目前收录 **76 款 AI 芯片 / 加速卡**、**14 家国内外厂商**、**29 个架构代际**、**24 套整机与超节点系统（含 16 套超节点）**：
  - **NVIDIA (37 款 + 7 套系统)**：Volta → Turing → Ampere → Hopper → Ada Lovelace → Blackwell → Rubin，覆盖数据中心训练/推理卡、工作站全系（RTX 6000 Ada / RTX PRO 4000·4500·5000 48G/72G·6000 Blackwell），特别标注 **6 款中国特供型号**（A800 / H800 / H20 / L20 / L2 / B30A）及 DGX / HGX / GB200 NVL72 / GB300 NVL72 / Vera Rubin NVL144 / Rubin Ultra NVL576。
  - **海外多厂商 (14 款 + 8 套系统)**：
    - **AMD Instinct**：MI300X (192GB HBM3)、MI325X (256GB HBM3e)、MI350X / MI355X (3nm CDNA 4, 288GB HBM3e, 10.1 PF FP4) 及 8-GPU 节点。
    - **Google Cloud TPU**：TPU v5e / v5p (8,960 芯 Pod) / v6e Trillium (256 芯 Pod) / 第 7 代 **Ironwood (TPU7x, 9,216 芯 42.5 EF FP8 Pod)**。
    - **AWS Trainium**：Trainium1 / Trainium2 (Trn2 UltraServer 64 芯) / 3nm Trainium3 (**Trn3 UltraServer 144 芯 20.7 TB HBM3e**)。
    - **Intel Gaudi**：Gaudi 2 (HL-225H)、Gaudi 3 OAM (HL-325L) 与 PCIe (HL-338)（片上原生 24×200GbE RoCE v2）及 8 卡节点。
  - **华为昇腾 (13 款 + 8 套系统，重点专题)**：Ascend 910A / 310P / Atlas 300I Duo / 910B1–B4 (A2) / 910C (A3) / 950PR (Atlas 350) / 950DT (A5) / 960DT & 960PR (A6) / 970；整机与超节点覆盖 Atlas 800T A2/A3、**Atlas 900 A3 SuperPoD (CloudMatrix 384)**、**Atlas 850E 企业风冷超节点**、**Atlas 950 SuperPoD（64卡计算柜 / 8192卡满配）**、**Atlas 960E SuperPoD（4096卡 Hi-ONE NPO 光引擎）** 与 **Atlas 960 SuperPoD（15488卡）**。
  - **国产其他 8 家主力厂商 (12 款公卡 + 1 套超节点)**：寒武纪思元 370-X8 / 590、海光 DCU 深算二号 K100-AI、沐曦曦云 C500 / C550、摩尔线程 MTT S4000 / S5000、百度昆仑芯 R200-8F / P800 及**天池 512 超节点**、壁仞 BR100、燧原云燧 T20、天数智芯天垓 150。
- **开箱即用**：纯原生 **HTML5 + CSS3 + Vanilla JS + 内联 SVG** 实现，**零构建、零外部框架依赖、支持完全离线使用**，数据全部集中在单文件 [`assets/data.js`](assets/data.js)。

---

## 核心功能

| 模块 | 说明 |
| :--- | :--- |
| **14 大专题视图** | 包含「总览对比」、「**华为昇腾 & 超节点**」、「**整机 / 超节点全景**」、「**综合对比与 Roofline 图**」、「**国产 AI 芯片生态**」、「**海外多厂商生态 (AMD/TPU/Trainium/Gaudi)**」、「**大模型显存估算与选型计算器**」、「**全球训练卡对比 (海内外全阵营)**」，以及 NVIDIA `Ampere` / `Hopper` / `Blackwell` / `Rubin` / `推理卡` / `消费卡` 专页 |
| **大模型显存估算与选型计算器** | 支持 Dense / MoE 架构（内置 Llama 3 / Qwen3 / DeepSeek-R1 671B MLA / 1T MoE 等预设）、推理 / LoRA / 全参训练模式、GQA & MLA KV Cache 拆解，实时匹配全库芯片与超节点并给出卡数、拓扑与理论 Decode 带宽上限 |
| **多维检索与阵营筛选** | 支持按型号、厂商、架构、显存类型（如 `HiZQ 2.0`、`HBM3e`）、互联协议（如 `灵衢`、`NVLink`）实时搜索；支持按 `NVIDIA / 华为昇腾 / 国产其他 / 仅看国产 / 中国特供` 与架构、分类多条件组合筛选 |
| **交互式 Roofline 与超节点图表** | 纯原生 SVG 离线渲染：支持切换 `BF16 / FP8 / FP4 / INT8` 的对数坐标 **Roofline 算存比散点图**（带等算存比斜线与点击加对比），以及 **超节点多维条形对比图**（FP8/FP4/BF16/HBM/互联总带宽/单域卡数） |
| **一键快捷对比 & 弹窗横评** | 内置多组热点预设对决（如 `华为昇腾 vs NVIDIA 旗舰`、`CloudMatrix 384 vs GB200 NVL72`、`Atlas 950/960E vs VR144/NVL576`、`国产训练卡大横评`），勾选任意 2 款及以上芯片或超节点即可唤起对比弹窗，自动计算**算存比 (OP/B)** 与 **能效比 (TF/W)** 并高亮最优项 |
| **AI Infra 工程派生排行** | 自动计算并排行全量数据中心卡的 Roofline 拐点（OP/B）、单位功耗算力（TF/W）与互联/显存带宽比 |

---

## 数据口径说明

为了保证不同厂商、代际和形态之间**公平可比**，本项目严格遵循以下数据规范：

1. **算力统一采用稠密值（Dense）**：FP64 / FP32 / TF32 / FP16 / BF16 / FP8 / FP4 单卡单位为 **TFLOPS**，INT8 单位为 **TOPS**；整机与超节点统一为 **PFLOPS**（`>= 1,000 PF` 自动格式化为 `EF`）。启用 `2:4` 结构化稀疏时可在此基础上 **× 2**。
2. **带宽与功耗**：显存带宽与卡间互联双向聚合带宽（NVLink / 灵衢 UB / HCCS / MTLink / MetaXLink / XPU-Link 等）统一为 **GB/s**；TDP 统一为 **W**。
3. **空值约定**：硬件不支持或官方未公开的参数统一记为 `null`（前端展示为 `-`，排序时自动置底），不做臆测。
4. **单柜 vs 跨柜超节点口径**：超节点对比中同时标注**单机柜规格**（如 `GB200/GB300 NVL72`、`Vera Rubin NVL144`、`Atlas 950 64卡计算柜`）与**跨柜满配全光域规格**（如 `CloudMatrix 384 16柜`、`Atlas 950 8192卡 160柜`、`Atlas 960E 4096卡 NPO`），避免混淆单柜密度与全互联域上限。
5. **数据来源**：以 NVIDIA 官方 Datasheet / GTC、华为官网 (`hiascend.com`) / 华为全联接大会 HC 2025 & 2026、以及各国产厂商公开发布会与白皮书为准；标记 `future: true` 的路线图型号将随商用定版持续校准。

---

## 项目结构

```text
GPU-Database/
├── index.html              # 总览对比页（核心统计 + 专题入口 + 全厂商交互对比表）
├── huawei.html             # 华为昇腾 & 超节点旗舰专页（910A→970 + Atlas 900/950/960E NPO）
├── systems.html            # 整机 / 超节点全景对比页（NVL 机柜 × 华为 Atlas × 天池 512）
├── compare.html            # 综合对比分析页（Roofline 散点图 + 超节点条形图 + 派生比率表 + 架构洞察）
├── domestic.html           # 国产 AI 芯片生态专页（8 大国产厂商公卡汇总 + 华为对比锚点）
├── overseas.html           # 海外多厂商生态专页（AMD Instinct / Google TPU / AWS Trainium / Intel Gaudi）
├── calculator.html         # 工程计算小工具（大模型显存估算 + 单卡/多卡与超节点自动选型）
├── ampere.html             # NVIDIA Ampere 架构专页
├── hopper.html             # NVIDIA Hopper 架构专页
├── blackwell.html          # NVIDIA Blackwell 架构专页
├── rubin.html              # NVIDIA Rubin 架构专页
├── training.html           # 全球训练卡对比专页（海内外 14 厂商 49 款训练/旗舰卡横评与多维排行）
├── inference.html          # 推理专用卡专页（全厂商推理卡与 PD 分离 Prefill 芯）
├── consumer.html           # 消费 / 工作站卡专页（RTX 4090 / 5090 / PRO 6000）
├── assets/
│   ├── data.js             # 核心数据集（VENDORS / ARCHS / CATS / GPUS / SYSTEMS）
│   ├── app.js              # 表格、超节点对比、纯 SVG Roofline 与条形图交互引擎
│   ├── calculator.js       # 显存估算与单卡/超节点智能推荐引擎
│   ├── layout.js           # 全站共享布局：分组导航（桌面下拉 / 移动端折叠）、页脚站点地图、返回顶部
│   └── style.css           # 全局样式与多厂商视觉体系（暖象牙底 × NVIDIA 绿 × 华为红 × 海外青 × 国产蓝）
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

修改 `assets/data.js` 后，运行零依赖校验脚本与语法检查确认无误：

```bash
node scripts/validate-data.js
node --check assets/data.js && node --check assets/app.js && node --check assets/calculator.js && node --check assets/layout.js
```

---

## 如何参与贡献

非常欢迎每一位对 **GPU/NPU 硬件、CUDA/CANN、LLM Infra、超节点架构与前端可视化** 感兴趣的朋友参与共建！详细步骤请参阅 [CONTRIBUTING.md](CONTRIBUTING.md)。

---

## Roadmap & 期待你的加入

- [x] **华为昇腾全系与超节点专题**：收录 910A → 910B/C → 950PR/DT → 960/970 与 CloudMatrix 384 / Atlas 850E / Atlas 950 / Atlas 960E NPO / Atlas 960
- [x] **国产主流 AI 芯片公卡横评**：收录寒武纪、海光、沐曦、摩尔线程、昆仑芯（含天池 512 超节点）、壁仞、燧原、天数智芯
- [x] **交互式可视化图表**：纯原生 SVG Roofline 算存比散点图、超节点多维对比图、单卡算存比/能效比派生表
- [x] **海外多厂商扩展**：收录 AMD Instinct（MI300X / MI325X / MI350X / MI355X）、Google TPU（v5e / v5p / v6e / Ironwood）、AWS Trainium (1/2/3) / Intel Gaudi (2/3) 及配套 Pod / UltraServer
- [x] **工程计算小工具**：支持按目标模型参数量（如 70B / 235B MoE / 671B DeepSeek MLA / 1T）估算推理/LoRA/全参训练显存占用与推荐单卡/超节点配置
- [ ] **数据导出与分享**：支持将筛选结果导出为 JSON / CSV / Markdown 表格；支持通过 URL 参数分享多卡/超节点对比链接
- [ ] **体验优化**：支持暗黑模式（Dark Mode）、中英文双语切换（i18n）

---

## 开源协议

本项目基于 [MIT License](LICENSE) 开源，欢迎自由使用、二次开发与分发；引用数据时欢迎注明出处。
