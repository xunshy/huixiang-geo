# API 约定 v0.1

Base URL：`/api`。所有响应为 JSON；时间使用 ISO 8601 格式。前后端以本文件为准并行开发，前端可先用 `frontend/mocks/` 中的同结构假数据。

## 1. 项目（品牌）
`POST /api/projects`
```json
{
  "site_url": "https://www.example.com",
  "industry": "家用净水器",
  "products": ["厨下反渗透净水器"],
  "aliases": ["清泉", "QingQuan", "清泉 RO600"],
  "competitors": ["沁源", "碧水", "汇净"],
  "locale": "zh-CN"
}
```
→ `201 { "id": "prj_...", ...输入字段, "profile": null, "created_at": "..." }`

`POST /api/projects/{id}/profile` 抓取官网并生成品牌画像
→ `{ "business": "...", "selling_points": ["..."], "audience": ["..."], "scenarios": ["..."], "facts": {"废水比": "2:1"} }`
`PUT /api/projects/{id}/profile` 服务方手动修改画像

## 2. 问题集
`POST /api/projects/{id}/questions:generate`
```json
{ "per_stage": 5, "branded_ratio": 0.2 }
```
→
```json
{ "questions": [
  { "id": "q_1", "text": "2026 年家用净水器推荐哪个牌子？",
    "stage": "choose_brand", "persona": "租房上班族", "branded": false }
] }
```
`stage` 取值：`discover`（发现问题）| `solution`（找方案）| `compare`（比较）| `choose_brand`（选品牌）| `brand_check`（品牌认知）

`GET/PUT /api/projects/{id}/questions` 查询或整体替换问题集

## 3. 检测
`POST /api/projects/{id}/runs`
```json
{ "platforms": ["chatgpt", "perplexity", "deepseek"], "samples": 3 }
```
→ `202 { "id": "run_...", "status": "queued", "estimated_calls": 216, "estimated_cost_usd": 1.8 }`

`GET /api/runs/{run_id}` → `{ "status": "queued|running|done|failed", "progress": {"done": 120, "total": 216}, "errors": [] }`

平台标识：`chatgpt` `perplexity` `deepseek` `gemini` `claude` `doubao` `kimi` `qwen` `yuanbao`

## 4. 回答与解析
`GET /api/runs/{run_id}/answers?platform=&stage=&mentioned=`
```json
{ "items": [{
  "id": "ans_...", "question_id": "q_1",
  "question": { "text": "2026 年家用净水器推荐哪个牌子？", "stage": "choose_brand", "branded": false },
  "platform": "deepseek", "sample": 1,
  "text": "原始回答全文", "citations": [{"url": "https://zhihu.com/...", "domain": "zhihu.com"}],
  "analysis": {
    "mentioned": true, "rank": 2, "competitors": [{"name": "沁源", "rank": 1}],
    "sentiment": "neutral", "own_site_cited": false,
    "accuracy": {"ok": false, "issues": ["废水比写成 3:1，官网为 2:1"]}
  },
  "created_at": "..."
}] }
```

## 5. 报告
`GET /api/runs/{run_id}/report`
```json
{
  "score": 38,
  "metrics": { "mention_rate": 0.21, "top1_rate": 0.06, "avg_rank": 3.4,
               "citation_rate": 0.04, "sov": 0.14,
               "sentiment": {"positive": 0.3, "neutral": 0.6, "negative": 0.1},
               "accuracy_rate": 0.82 },
  "by_platform": { "deepseek": { "mention_rate": 0.25 } },
  "matrix": { "deepseek": { "discover": 0.33, "solution": 0.28, "compare": 0.22, "choose_brand": 0.11 } },
  "competitors_sov": { "沁源": 0.39, "碧水": 0.28 },
  "citation_sources": [{ "domain": "zhihu.com", "share": 0.31 }],
  "meta": { "questions": 24, "platforms": 4, "samples": 3, "answers": 288, "collected_via": "official API",
            "citation_unsupported_platforms": ["deepseek"],
            "platforms_list": ["chatgpt", "perplexity", "deepseek", "doubao"],
            "project": { "id": "prj_...", "brand": "清泉", "site_url": "https://...", "industry": "家用净水器" } }
}
```
`GET /api/runs/{run_id}/report.pdf` 导出 PDF

## 6. 优化方案（B2）
`POST /api/runs/{run_id}/plan` → 
```json
{
  "gaps": [{ "priority": 1, "title": "租房/免打孔场景缺席", "question_ids": ["q_3","q_7"], "evidence": "竞品在 4 个平台被推荐" }],
  "onsite":  [{ "action": "新增租房净水方案问答页", "reason": "补场景缺口" }],
  "offsite": [{ "channel": "zhihu.com", "action": "回答高赞选购问题", "reason": "占引用 31%" }],
  "corrections": [{ "fact": "废水比", "correct": "2:1", "stated": ["3:1"], "wrong_in": ["deepseek"] }],
  "questions": { "q_3": { "text": "租房不能打孔有什么净水办法？", "stage": "solution" } },
  "targets": { "mention_rate": 0.35, "citation_rate": 0.12, "sov": 0.22 }
}
```
`GET /api/projects/{id}/compare?before={run_id}&after={run_id}` 复测前后对比

## 6.5 定制方案预约（v0.2 新增）
`POST /api/bookings`
```json
{
  "project_id": "prj_...", "run_id": "run_...",
  "package": "diagnosis|quarterly|annual",
  "contact_name": "陈女士", "contact": "微信号或工作邮箱",
  "gap_titles": ["租房/免打孔场景缺席"], "note": "选填"
}
```
→ `201 { "id": "bk_...", "status": "received", "created_at": "..." }`
- `contact_name`、`contact` 必填，`contact` 长度 ≤ 120；后端只入库，不发送任何外部消息
- 联系方式属于个人信息：不写入日志，列表接口暂不提供
- 前端只有在收到 201 后才显示"已收到"；mock 模式下必须显示"示例模式，未实际提交"

## 7. 错误格式
`{ "error": { "code": "provider_unavailable", "message": "DeepSeek 接口超时，已重试 3 次" } }`
