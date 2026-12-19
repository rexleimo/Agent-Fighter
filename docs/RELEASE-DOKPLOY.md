# 用 Dokploy 部署 Agent Fighting League

游戏和 PostgreSQL 在 Dokploy 分别创建，使用同一个可互通的内网。游戏直接拉取 `main`，通过仓库根目录的 Dockerfile 构建。无需 Compose、手动补丁或 CI/CD。

## 1. 准备 PostgreSQL

新装时在项目中添加 **Database → PostgreSQL**。建议选择 PostgreSQL 16，服务名 `afl-db`，数据库名和用户名均可填 `afl`，密码单独生成。先部署数据库，保持外部端口关闭。等它就绪后，从 [Internal Credentials](https://docs.dokploy.com/docs/core/databases/connection) 复制 **Internal Connection URL**，只填进游戏的环境变量。

已有 AFL 数据库时直接沿用原库和原密钥。迁移只能在指定库内创建或更新表，不能把数据从旧库搬到新库。若要从旧 Compose 换到独立服务，先备份、恢复数据库并迁移游戏卷，确认数据完整前保留旧服务和卷。两个游戏实例不能同时写同一份联赛数据。

## 2. 新建或更新游戏 Application

在同一环境添加 **Application**，或编辑原有游戏应用。若此前设置过 `docker-entrypoint.sh` 的 Patch，先移除该补丁并清空自定义启动命令，以免覆盖仓库的默认入口。

| 设置 | 填写内容 |
| --- | --- |
| 应用名 | `afl-game` |
| [Provider](https://docs.dokploy.com/docs/core/providers) | Git / Custom Git，公开 HTTPS |
| Repository URL | `https://github.com/rexleimo/Agent-Fighter.git` |
| Branch | `main` |
| Build Type | Dockerfile |
| Dockerfile Path | `Dockerfile`（仓库根目录） |
| Run Command / Entrypoint | 留空 |
| Auto Deploy | 关闭，按需手动 Deploy |
| Replicas | `1`，更新顺序选先停旧实例再启动新实例 |
| Advanced → Volumes | 持久卷 `afl-data` 挂到 `/app/data`。升级时沿用原卷 |
| Domains | 游戏域名，HTTPS，Path 填 `/`，Container Port 填 `8787` |

## 3. 填写游戏 Environment

```dotenv
DATABASE_URL=替换为独立 PostgreSQL 的完整 Internal Connection URL
BETTER_AUTH_SECRET=替换为独立生成的随机密钥
BETTER_AUTH_URL=https://game.example.com
AFL_TRUST_PROXY=1
```

- 连接串以 `postgres://` 或 `postgresql://` 开头。使用有建表和创建 schema 权限的库用户。容器内的 `localhost` 指向游戏自身。
- 新装时可用 `openssl rand -hex 32` 生成登录密钥，之后沿用。请勿提交连接串、密钥或把它们写入构建参数。
- 将示例网址换成实际站点地址，含 `https://` 且末尾不加斜杠。默认信任该来源，额外来源可通过 `BETTER_AUTH_TRUSTED_ORIGINS` 显式指定，多个来源用逗号分隔。
- 这里假定通过 Dokploy 的可信反向代理访问游戏。不要额外将 8787 映射到公网。直连容器时保留 `AFL_TRUST_PROXY=0`。

## 4. 启动守擂 Agent

使用上面的单个 Application 时，游戏进程自动加载守擂策略并接受对战，不需要额外启动命令。公开版默认运行 Duelist。启用私有擂主时，在游戏应用中把服务器上的私有模块只读挂载到 `/app/private/champion.mjs`，然后重新部署。要强制要求 RONIN，可加 `AFL_CHAMPION_MODULE=/app/private/champion.mjs`，此时文件缺失会阻止启动。

用仓库的 [Docker Compose](../docker-compose.yml) 部署时，默认会启动独立的 `agent` 服务，游戏等它就绪再启动。此时在 Compose 环境中设置 `AFL_CHAMPION_FILE` 为部署主机上私有模块的绝对路径。只给 `agent` 挂载文件，游戏通过内部网络向它请求出招。两个模式都沿用独立 PostgreSQL，具体见[擂主挑战赛](challenge.md)。

访问游戏的 `/api/challenge`。确认 `ready` 为 `true`，`mode` 为 `local`（游戏内）或 `service`（独立容器）。启用私有模块后，`name` 应为 `RONIN` 且 `private` 为 `true`。

## 5. 部署、建表与首次登录

1. 初次部署时先把访问范围限制为管理员自己。保存上述设置后点击 **Deploy**。Dokploy 构建镜像，游戏以非 root 用户运行，启动前按顺序执行 `drizzle/` 下待执行的迁移。迁移失败时容器停止，修好配置后重新部署即可。
2. 日志应出现 `[afl] PostgreSQL migrations complete`。访问 `/healthz`，确认 `status` 为 `ok` 且 `accounts` 为 `true`。若没有任何账号配置，裸镜像保留无账号试玩模式，`accounts` 为 `false`。
3. 新库访问 `/setup` 创建第一位管理员。再检查 `/api/setup/status`，确认 `needsSetup` 为 `false` 后开放访问。已有管理员却被要求重新初始化时，先核对数据库地址。
4. 重新部署时已执行的迁移会跳过。账号和玩家资料由 PostgreSQL 保存，联赛状态、回放和训练数据保存在 `/app/data`。请为数据库和卷分别设置备份。

更新时先备份两处数据，再手动部署最新 `main`。回滚应用版本不会自动回滚数据库结构。
