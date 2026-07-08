# 个人工作助手

本项目是一个本地优先的个人工作记录与汇报生成工具。当前骨架包含：

- `apps/web`：Next.js + React 前端
- `apps/api`：Python FastAPI 后端
- MySQL：本地数据库，默认库名 `personal_assistant`
- Alembic：数据库迁移

## 启动后端

```bash
cd apps/api
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
alembic upgrade head
uvicorn app.main:app --reload --port 8000
```

将 `apps/api/.env` 中的 `DATABASE_URL` 改成本机 MySQL 连接，例如：

```bash
DATABASE_URL=mysql+pymysql://root:<password>@127.0.0.1:3306/personal_assistant?charset=utf8mb4
```

## 启动前端

```bash
cd apps/web
npm install
npm run dev
```

前端默认请求 `http://localhost:8000`，可通过 `apps/web/.env.local` 设置：

```bash
NEXT_PUBLIC_API_BASE_URL=http://localhost:8000
```

## 当前可用闭环

- 查看今日工作台
- 输入自然语言工作记录并解析为候选任务
- 保存工作日志和任务
- 查看、筛选、创建、更新、删除任务
- 创建、编辑、归档/删除项目
- 生成日报/周报草稿
- 保存和查看历史报告

AI Key 未配置时，后端会使用本地启发式解析和报告生成，保证 MVP 可以先跑通。

## AI 配置

后端兼容 OpenAI Chat Completions 接口。当前示例配置使用 DeepSeek：

```bash
OPENAI_BASE_URL=https://api.deepseek.com
OPENAI_MODEL=deepseek-v4-flash
```

真实 `OPENAI_API_KEY` 只写入 `apps/api/.env`，不要提交到 Git。
