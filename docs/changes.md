# 变更与待办记录

## 待办（评审中发现，尚未排期）
| 日期 | 来源 | 内容 | 原因 |
|---|---|---|---|
| 2026-11-26 | A5 评审（Claude） | 服务方查看预约的后台：带登录鉴权的预约列表与状态流转（received → contacted → closed） | `POST /api/bookings` 只入库，目前没有任何界面能看到预约，预约成功页承诺"1 个工作日内联系"却无人跟进 |
| 2026-11-26 | C9 评审（Claude） | 演示脚本 URL 列表补上 report.pdf 与 bookings | 联调时方便直接访问 |
| 2026-12-01 | 用户需求（Claude） | 后端：未配 Key / 平台全部不可用 / 全站日预算用完时返回 `503 {"error":{"code":"ai_maintenance"}}`；加全站日预算熔断、每用户并发 1、CORS 仅放行 Pages 域名 | 防盗刷与维护提示，详见 `docs/billing-and-key-safety.md` |
| 2026-12-01 | 用户需求（Claude） | 后续：登录 + Turnstile 人机验证 + 点数预扣结算 + 支付回调加点 | 公开上线收费前必须具备 |
| 2026-11-26 | A2 评审（Claude） | 前端 mock 问题集里"比较"阶段点名竞品的题应归入 brand_check | 与 question_gen 规则一致；接真实后端后已由后端校验 |

## 已生效的约定变更
| 日期 | 变更 | 说明 |
|---|---|---|
| 2026-11-26 | api-contract 新增 6.5 `POST /api/bookings` | A4 评审发现预约无后端，C8 实现 |
| 2026-11-26 | 报告引用率：不支持引用的平台返回 null，并列入 `meta.citation_unsupported_platforms` | kimi、qwen、deepseek 无结构化引用 |
| 2026-11-26 | GEO 综合分：排名、情感、准确度三项乘以整体提及率 | 防止低曝光品牌分数虚高（C5 评审） |
| 2026-12-01 | 前端 AI 维护态 + 全局点击动效 + Pages 构建密钥扫描（Claude，经用户直接要求修改 frontend/） | 新增 `lib/aiStatus.ts`、`MaintenanceNotice.tsx`、`ClickEffects.tsx`；Pages 版提交检测时弹出维护提示，不再走 Mock 流程 |
| 2026-11-30 | C12 公网 GitHub Pages 部署请求（Codex） | 为 frontend 增加静态导出模式、兼容仓库子路径和在线示例入口，生成文件发布到 gh-pages；现有 Next.js 服务端模式继续支持独立后端 |
