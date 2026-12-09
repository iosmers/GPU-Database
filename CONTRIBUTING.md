# 参与贡献指南 (Contributing Guide)

感谢你对 **GPU-Database** 的关注！无论你是想修正一个参数错误、补充新款 GPU/超节点数据，还是想改进可视化与交互功能，都非常欢迎参与共建。

---

## 1. 数据口径规范（非常重要）

为了确保所有硬件数据可直接横向对比，新增或修改 [`assets/data.js`](assets/data.js) 时请务必遵守以下标准：

1. **统一使用稠密算力（Dense）**
   - 很多厂商宣传稿或发布会 PPT 默认给出的是 `2:4` 结构化稀疏（Structured Sparsity）算力，往往是稠密值的 **2 倍**。
   - **请务必核对官方 Datasheet / 架构白皮书中的 Dense（non-sparse）数值**，必要时除以 2，并在 `note` 字段中注明原宣传口径（例如 RTX 5090 备注中的 `官方 3352 AI TOPS = FP4 稀疏值`）。
2. **统一物理单位**
   - 浮点算力（`fp64` / `fp64tc` / `fp32` / `tf32` / `fp16` / `bf16` / `fp8` / `fp4`）：**TFLOPS**（单卡），整机系统 `SYSTEMS` 为 **PFLOPS**。
   - 整数算力（`int8`）：**TOPS**。
   - 显存容量（`mem.size`）：**GB**。
   - 显存带宽（`mem.bw`）与 NVLink 双向聚合带宽（`ic.nvlink`）：**GB/s**。
   - 功耗（`tdp`）：**W**。
3. **空值处理**
   - 不支持该精度或官方尚未公布的参数，一律填写 `null`，不要填 `0`、`"N/A"` 或 `""`。
4. **未上市与特供标记**
   - 尚未正式量产/出货或参数来自发布会预告的型号，请添加 `future: true`。
   - 受出口管制影响的中国特供降规版本，请设置 `china: true`。
5. **必须附上数据来源**
   - 提交 PR 或 Issue 时，请在说明中贴出官方 Datasheet、架构白皮书、GTC 官方博客或可信技术媒体链接，方便审阅核验。

---

## 2. 数据字段说明 (`assets/data.js`)

### 单卡条目 (`GPUS`)

| 字段 | 类型 | 必填 | 说明 |
| :--- | :--- | :---: | :--- |
| `id` | `string` | 是 | 全局唯一 slug（小写字母、数字、短横线），如 `"h200-sxm"` |
| `name` | `string` | 是 | 显示名称，如 `"H200 SXM"` |
| `arch` | `string` | 是 | 必须在 `ARCHS` 中定义的架构 key |
| `cat` | `string` | 是 | 必须在 `CATS` 中定义的分类 key（`train` / `infer` / `consumer`） |
| `future` | `boolean` | 否 | 未正式上市的路线图型号填 `true` |
| `release` | `string` | 是 | 发布时间，如 `"2024-03"`、`"2025-H2"` |
| `process` | `string` | 是 | 制程与封装，如 `"TSMC 4NP (双 die)"` |
| `form` | `string` | 是 | 物理形态，如 `"SXM5"`、`"PCIe 双槽"` |
| `china` | `boolean` | 是 | 是否中国特供版本 |
| `compute` | `object` | 是 | 必须包含 `fp64`, `fp64tc`, `fp32`, `tf32`, `fp16`, `bf16`, `fp8`, `fp4`, `int8`，值为正数或 `null` |
| `mem` | `object` | 是 | `{ size: number, type: string, bw: number }` |
| `ic` | `object` | 是 | `{ nvlink: number\|null, nvlinkGen: string\|null, pcie: string\|null }` |
| `tdp` | `number\|null` | 是 | 功耗（W）或 `null` |
| `note` | `string` | 是 | 简明定位、架构亮点或出口管制背景说明 |

### 整机 / 超节点条目 (`SYSTEMS`)

| 字段 | 类型 | 说明 |
| :--- | :--- | :--- |
| `id`, `name`, `arch`, `release` | `string` | 基础信息（`arch` 必须在 `ARCHS` 中） |
| `gpus`, `cpu`, `totalMem`, `memBw` | `string` | 节点/机柜级硬件配置摘要 |
| `compute` | `object` | `{ bf16, fp8, fp4 }`，单位 **PFLOPS / POPS (Dense)**，不支持填 `null` |
| `nvlinkDomain`, `network`, `power`, `form`, `note` | `string` | 互联域、网络、功耗、散热/机柜形态与说明 |

---

## 3. 前端与可视化开发约定

- **保持零运行时外部依赖**：尽量使用原生 HTML5 / CSS3 / ES6+ JavaScript 实现，避免引入重型构建链路或 CDN 外部脚本，确保项目开箱即用、可离线打开。
- **沿用视觉设计变量**：样式修改请尽量复用 [`assets/style.css`](assets/style.css) 顶部的 CSS 变量（`--bg`、`--bg-elev`、`--green`、`--border` 等），保持整体「象牙底 × NVIDIA 绿」的统一风格。
- **兼容性**：确认桌面端和移动端（`<= 700px`）均能正常展示，表格和导航栏无错位。

---

## 4. 本地验证与提交 PR

```bash
# 1. 校验 assets/data.js 语法、字段完整性与重复 ID
node scripts/validate-data.js

# 2. 启动本地服务并打开浏览器检查受影响页面
python3 -m http.server 8080
```

确认以下检查项后即可提交 Pull Request：

- [ ] `node scripts/validate-data.js` 执行通过
- [ ] 已确认所有算力数据均为 **Dense（稠密）** 口径
- [ ] 已在本地浏览器验证表格排序、筛选、卡片和横向对比弹窗正常
- [ ] PR 描述中已附上官方数据来源链接（如涉及参数变更）

再次感谢你的贡献！
