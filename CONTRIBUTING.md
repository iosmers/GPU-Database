# 参与贡献指南 (Contributing Guide)

感谢你对 **GPU-Database** 的关注！无论你是想修正一个参数误差、补充新款 GPU/NPU 或超节点数据，还是想改进可视化与交互功能，都非常欢迎参与共建。

---

## 1. 数据口径规范（非常重要）

为了确保 NVIDIA、华为昇腾及各国产厂商硬件数据可直接横向对比，新增或修改 [`assets/data.js`](assets/data.js) 时请务必遵守以下标准：

1. **统一使用稠密算力（Dense）**
   - 很多厂商宣传稿或发布会 PPT 默认给出的是 `2:4` 结构化稀疏（Structured Sparsity）算力，往往是稠密值的 **2 倍**。
   - **请务必核对官方 Datasheet / 架构白皮书中的 Dense（non-sparse）数值**，必要时除以 2，并在 `note` 字段中注明原宣传口径。
2. **统一物理单位**
   - 浮点算力（`fp64` / `fp64tc` / `fp32` / `tf32` / `fp16` / `bf16` / `fp8` / `fp4`）：单卡为 **TFLOPS**，整机/超节点 `SYSTEMS` 为 **PFLOPS**（1,000 PF = 1 EF）。
   - 整数算力（`int8`）：**TOPS**。
   - 显存容量（`mem.size`）：**GB**。
   - 显存带宽（`mem.bw`）与卡间互联双向聚合带宽（`ic.nvlink`，兼容 NVLink / 灵衢 UB / HCCS / MTLink / MetaXLink / XPU-Link 等）：**GB/s**。
   - 功耗（`tdp`）：**W**。
3. **空值处理**
   - 硬件不支持该精度或官方尚未公开的参数，一律填写 `null`，不要填 `0`、`"N/A"` 或 `""`，切勿臆测未公开数据。
4. **未上市与特供标记**
   - 尚未正式量产/出货或参数来自发布会路线图的型号，请添加 `future: true`。
   - 受出口管制影响的 NVIDIA 中国特供降规版本，请设置 `china: true`（国产自研芯片保持 `china: false`，通过 `vendor` 标识阵营与来源）。
5. **必须附上数据来源**
   - 提交 PR 或 Issue 时，请在说明中贴出官方 Datasheet、架构白皮书、GTC / 华为全联接大会等可信来源链接，方便审阅核验。

---

## 2. 数据字段说明 (`assets/data.js`)

### 厂商定义 (`VENDORS`)

每个厂商包含 `{ name, short, group, origin }`，其中 `group` 必须为 `"nvidia" | "intl" | "huawei" | "domestic"`，`origin` 为 `"intl" | "cn"`。

### 单卡条目 (`GPUS`)

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| `id` | `string` | 是 | 全局唯一 slug（小写字母、数字、短横线），如 `"ascend-950dt"` |
| `name` | `string` | 是 | 显示名称，如 `"Ascend 950DT (A5)"` |
| `vendor` | `string` | 是 | 必须在 `VENDORS` 中定义的厂商 key |
| `arch` | `string` | 是 | 必须在 `ARCHS` 中定义的架构 key |
| `cat` | `string` | 是 | 必须在 `CATS` 中定义的分类 key（`train` / `infer` / `consumer`） |
| `future` | `boolean` | 否 | 未正式上市的路线图型号填 `true` |
| `release` | `string` | 是 | 发布时间，如 `"2026-Q4"`、`"2027-Q1"` |
| `process` | `string` | 是 | 制程与微架构封装信息 |
| `form` | `string` | 是 | 物理形态，如 `"SXM6"`、`"OAM 模组"`、`"PCIe 双槽"` |
| `china` | `boolean` | 是 | 是否 NVIDIA 中国出口管制特供版本 |
| `compute` | `object` | 是 | 必须包含 `fp64`, `fp64tc`, `fp32`, `tf32`, `fp16`, `bf16`, `fp8`, `fp4`, `int8`，值为正数或 `null` |
| `mem` | `object` | 是 | `{ size: number, type: string, bw: number }` |
| `ic` | `object` | 是 | `{ nvlink: number\|null, nvlinkGen: string\|null, pcie: string\|null }`（字段名沿用 `nvlink` 以保持兼容，前端展示为「卡间互联」） |
| `tdp` | `number\|null` | 是 | 功耗（W）或 `null` |
| `note` | `string` | 是 | 简明定位、架构亮点或口径说明 |

### 整机 / 超节点条目 (`SYSTEMS`)

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id`, `name`, `vendor`, `arch`, `release` | `string` | 基础信息（`vendor` / `arch` 必须已在对应字典中定义） |
| `supernode`, `future`, `highlight` | `boolean` | 可选：是否超节点、是否路线图、是否重点高亮 |
| `gpus`, `cpu`, `totalMem`, `memBw` | `string` | 节点/机柜级硬件配置摘要 |
| `compute` | `object` | `{ bf16, fp8, fp4 }`，单位 **PFLOPS (Dense)**，不支持或未公开填 `null` |
| `nvlinkDomain`, `network`, `power`, `form`, `note` | `string` | 超节点互联域、水平网络、功耗、机柜/散热形态与说明 |
| `metrics` | `object` | 可选（推荐）：`{ chips, hbmTB, memBwTBs, scaleUpTBs, powerKW, racks }`，数值或 `null`，用于排序与超节点图表渲染 |

---

## 3. 前端与可视化开发约定

- **保持零运行时外部依赖**：使用原生 HTML5 / CSS3 / ES6+ JS / 内联 SVG，不引入构建工具或外部 CDN 脚本，确保可完全离线打开。
- **沿用视觉设计变量**：复用 [`assets/style.css`](assets/style.css) 顶部的 CSS 变量（`--bg`、`--green`、`--huawei`、`--domestic`、`--border` 等），保持暖象牙底 × 清晰阵营色的统一风格。
- **兼容性**：确认桌面端和移动端（`<= 780px`）均能正常展示，表格、图表与导航栏无错位。
- **新增页面**：导航由 [`assets/layout.js`](assets/layout.js) 统一生成，新增页面只需在其 `NAV` 数组中登记，并在页面中使用 `<nav class="topnav" id="topnav"></nav>` + `<script src="assets/layout.js"></script>`。

---

## 4. 本地验证与提交 PR

```bash
# 1. 校验 assets/data.js 语法、字段完整性与重复 ID
node scripts/validate-data.js

# 2. 检查前端脚本语法
node --check assets/data.js && node --check assets/app.js && node --check assets/calculator.js && node --check assets/layout.js

# 3. 启动本地服务并打开浏览器检查受影响页面
python3 -m http.server 8080
```

确认以下检查项后即可提交 Pull Request：

- [ ] `node scripts/validate-data.js` 与 `node --check` 执行通过
- [ ] 已确认所有算力数据均为 **Dense（稠密）** 口径
- [ ] 已在本地浏览器验证表格排序、筛选、图表渲染与横向对比弹窗正常
- [ ] PR 描述中已附上官方数据来源链接
