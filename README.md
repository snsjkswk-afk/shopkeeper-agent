# 电商问数 · 自然语言数据分析助手

**用一句话查询电商数仓，跟踪 SQL 的生成与执行，查看并复制结果。**

> 华东地区 2025 年第一季度销售额前 5 的商品有哪些？

在首页选择「热销排行」，确认时间和地区后提交。页面会依次显示检索、SQL 生成、校验和执行进度。拿到结果后，可以检查排名依据是销售额还是销量，再复制表格。

[我的改动](#我的改动) · [查询流程](#查询流程) · [首次运行](#首次运行) · [日常启动](#日常启动) · [验证方法](#验证方法)

![问数结果页示意，展示查询进度与结果表格](docs/images/shopkeeper-agent-query-result.jpg)

## 我的改动

本仓库基于 [didilili/shopkeeper-agent](https://github.com/didilili/shopkeeper-agent) 的 main 分支源码包。上游提供了元数据知识库、混合检索、LangGraph 工作流和 SQL 执行能力。我在此基础上接入百炼千问，调整交互，并处理流式查询中容易丢失结果的几种情况。

| 使用场景 | 本版本的处理 | 代码 |
| --- | --- | --- |
| 第一次提问 | 按销售、商品、热销排行和会员分类提供示例。点击后填入输入框，可以先改时间和筛选条件。 | [首页示例](frontend/src/components/EmptyState.tsx) |
| 接入模型 | 通过 OpenAI 兼容接口调用百炼 `qwen-plus`。密钥从环境变量读取，未配置时在问数界面提示。 | [配置加载](app/conf/app_config.py) · [查询服务](app/services/query_service.py) |
| 进度和结果同时到达 | 按 SSE 事件分隔符拆分响应，兼容 LF 与 CRLF。保留尚未收全的片段，等下一批数据到达后继续解析。 | [流式解析](frontend/src/lib/agentApi.ts) |
| 查询中断或用户取消 | 只更新仍在接收数据的消息。结果和错误一旦返回就保留。若连接提前结束且未收到结果，可编辑原问题后重试。 | [消息状态](frontend/src/App.tsx) |
| 复制结果 | 保留 `0` 和 `false` 等有效值，并提示复制成功或失败。 | [消息操作](frontend/src/components/MessageBubble.tsx) |
| Windows 重复启动 | 复用已有容器，检查前后端端口，等待服务可访问后打开浏览器。 | [启动脚本](启动问数.cmd) · [后端启动器](local_api.py) |

<details>
<summary>查看问数首页示意图</summary>

![问数首页与示例问题](docs/images/shopkeeper-agent-home.jpg)

</details>

## 查询流程

以「华东地区销售额前 5 的商品」为例，系统需要区分**销售额**和**销量**，确认**华东**对应哪一列的取值，再按商品汇总、排序并限制结果行数。

1. **准备知识库**。[构建脚本](app/scripts/build_meta_knowledge.py) 读取[元数据配置](conf/meta_config.yaml)。MySQL 存储元数据和教学数仓，TEI 生成向量，Qdrant 用于检索字段和指标，Elasticsearch 用于检索字段取值。
2. **检索上下文**。[LangGraph 工作流](app/agent/graph.py) 从问题中提取关键词，并行检索字段、取值和指标，合并后筛选相关表与指标。
3. **生成和执行 SQL**。[生成节点](app/agent/nodes/generate_sql.py) 根据上下文编写 SQL。[校验节点](app/agent/nodes/validate_sql.py) 用 MySQL 的 `EXPLAIN` 检查语句。校验失败时进入[修正节点](app/agent/nodes/correct_sql.py)，随后进入[执行节点](app/agent/nodes/run_sql.py)。
4. **返回结果**。[FastAPI 接口](app/api/routers/query_router.py) 通过 SSE 发送进度、结果或错误，React 页面按事件更新消息。

<details>
<summary>展开上游系统架构图</summary>

![元数据构建与在线查询流程](docs/images/shopkeeper-agent-system-architecture.svg)

</details>

> **使用范围**　本项目面向本地教学数仓。SQL 可执行并不保证统计口径正确。请核对时间范围、聚合维度和指标定义。项目没有完整的用户权限、SQL 白名单或审计机制，请勿直接连接生产数据或开放到公网。

## 首次运行

以下命令适用于 Windows PowerShell。准备好 Git、Python 3.14 或更高版本、uv、Docker Desktop（Linux 容器）、Node.js 和 pnpm。前端使用 [pnpm 10.33.0](frontend/package.json)。首次安装需要下载容器镜像和向量模型。

### 1. 获取本版本并安装依赖

已有本地副本时，直接进入项目根目录，从 `uv sync` 开始。克隆私有仓库需要相应的 GitHub 访问权限。

```powershell
git clone https://github.com/snsjkswk-afk/shopkeeper-agent.git
Set-Location shopkeeper-agent
uv sync
pnpm --dir frontend install
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
```

在项目根目录的 `.env` 中填写阿里云百炼北京地域的密钥。请勿把真实密钥提交到仓库。调用在线模型可能产生费用。

```dotenv
DASHSCOPE_API_KEY=替换为自己的密钥
```

### 2. 对齐 MySQL 端口

**首次使用仓库自带的 Compose 时，先把 [conf/app_config.yaml](conf/app_config.yaml) 中的 `db_meta.port` 和 `db_dw.port` 都改成 `3306`。** 仓库保留了本地复用服务时的 `3307` 配置。两个连接分别对应元数据库和教学数仓。

| 环境 | MySQL 端口映射 | 应用的两个端口 |
| --- | --- | --- |
| 使用[仓库自带的 Compose](docker/docker-compose.yaml) | `3306:3306` | 都填 `3306` |
| 已有这套项目的容器，主机端口为 3307 | `3307:3306` | 都保留 `3307` |

已有同名容器时，先用 `docker ps -a` 核对容器名、映射端口和用途。复用已配置好的项目环境可直接跳到[日常启动](#日常启动)。

### 3. 下载向量模型并启动依赖

启动 Docker Desktop 后，在项目根目录下载模型并创建服务。

```powershell
uv run hf download BAAI/bge-large-zh-v1.5 --local-dir docker/embedding/bge-large-zh-v1.5
docker compose -f docker/docker-compose.yaml up -d
docker compose -f docker/docker-compose.yaml ps
```

MySQL 在首次创建空数据卷时运行 [meta.sql](docker/mysql/meta.sql) 和 [dw.sql](docker/mysql/dw.sql)。等待 MySQL、Elasticsearch（9200）、Qdrant（6333）和向量服务（8081）就绪后再构建知识库。向量模型首次加载可能需要一些时间。

### 4. 构建知识库并启动应用

在第一个终端执行以下命令。知识库构建成功后再启动后端。

```powershell
uv run python -m app.scripts.build_meta_knowledge -c conf/meta_config.yaml
uv run python local_api.py
```

第二个终端也从项目根目录启动前端。

```powershell
pnpm --dir frontend dev --host 127.0.0.1 --strictPort
```

打开 [问数页面](http://127.0.0.1:5173/) 或 [接口文档](http://127.0.0.1:8000/docs)。[Vite](frontend/vite.config.ts) 默认把 `/api` 转发到 `http://127.0.0.1:8000`。

## 日常启动

首次配置完成后，先打开 Docker Desktop，再双击根目录的 [启动问数.cmd](启动问数.cmd)。脚本会尝试启动已有的 `mysql`、`elasticsearch`、`qdrant`、`embedding` 容器，检查 8000 和 5173 端口，两个服务可访问后自动打开页面。

脚本依赖本地的 `.venv`、前端依赖和 npm。它不会安装依赖、创建容器或构建知识库。如果 Docker Desktop 装在其他路径，请先手动启动它。若容器名称不同，请按实际名称启动相应服务，再按上节命令分别启动前后端。

## 验证方法

从首页选一个示例，或者在 PowerShell 中直接调用接口。下面的请求会使用配置的模型。

```powershell
$body = @{ query = "华东地区 2025 年第一季度销售额前 5 的商品有哪些？" } | ConvertTo-Json -Compress
& {
    $OutputEncoding = [System.Text.UTF8Encoding]::new($false)
    $body | curl.exe -N -H "Content-Type: application/json" --data-binary "@-" http://127.0.0.1:8000/api/query
}
```

响应为 SSE 数据流。每条 `data:` 消息中的 `type` 标明事件类型。正常完成时，可看到多条 `progress` 和最终的 `result`。若收到 `error`，请检查消息内容及后端日志。

| 手动检查 | 预期表现 |
| --- | --- |
| 修改示例中的地区或季度后提交 | 输入框保留修改，页面显示查询步骤，最终展示结果或明确的错误提示 |
| 返回结果前连接提前结束 | 若尚未收到终态消息，页面提示未收到结果，并提供「编辑后重试」 |
| 已收到结果后连接中断 | 已展示的结果不被连接错误覆盖 |
| 复制值为 `0` 或 `false` 的结果 | 剪贴板保留原值，页面显示复制状态 |

<details>
<summary>常见启动问题</summary>

- **MySQL 连接失败**　查看 `docker port mysql 3306` 显示的主机端口，核对两个数据库连接和数据库名。
- **构建知识库时向量服务连接失败**　检查模型目录中是否存在模型文件，再用 `docker logs --tail 50 embedding` 查看加载进度。
- **前端能打开但无法问数**　先访问接口文档，再检查根目录 `.env`、百炼模型配置和前端代理地址。修改配置后重启后端。
- **端口被占用**　确认本机 8000 和 5173 上运行的是本项目。若使用其他后端地址，在前端环境中设置 `VITE_DEV_PROXY_TARGET` 并重启 Vite。

</details>

## 来源与许可

上游项目为 [didilili/shopkeeper-agent](https://github.com/didilili/shopkeeper-agent)，保留原作者 didilili 的 [MIT 许可与版权声明](LICENSE)。文中示意图来自上游项目，界面以当前版本为准。更多原理可参考[上游配套教程](https://didilili.github.io/ai-agents-from-zero/)。
