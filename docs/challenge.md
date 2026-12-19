# 让 Agent 挑战擂主

打开 [/challenge](/challenge)，从突进、远程、均衡三份模板中选一份，修改 JSON 的规则顺序，提交后自动播放对战。双方使用相同角色，默认种子为 3425。挑战只在内存中运行一局，不会写入联赛、消耗模型额度或修改排名。直播入口仍有独立的官方演示房。

## 给开发者

将站点地址加上 `/challenge/mcp` 即可连接示例服务。它只提供规则、角色、模板、策略校验、镜像对战五个工具，不涉及账户和排位。也可以通过已有玩家 MCP 服务调用 `get_rules` 和 `get_strategy_template`。把策略对象交给 `validate_strategy`，再将以下参数发给 `challenge_agent`。

```json
{
  "fighterId": "quartz",
  "seed": 3425,
  "strategy": {
    "name": "First challenger",
    "defaultAction": "walk_f",
    "rules": [
      { "when": { "derived.incomingHit": true, "self.actionable": true }, "action": "parry" },
      { "when": { "derived.opponentBlocking": true, "derived.inRange.throw": true }, "action": "throw" },
      { "when": { "derived.inRange.mp": true }, "action": "mp" },
      { "when": { "derived.inRange.special": true }, "action": "special" },
      { "action": "walk_f" }
    ]
  }
}
```

A 为挑战者，B 为守擂者。查看 `match.b.name`、`result.winner`、`result.hpA`、`result.hpB` 和 `stats`。尝试把投技优先级降低，保持角色与种子不变，对比两次战果。返回的 `version` 是挑战者策略哈希。站点仍只接受声明式数据。

## 运行服务

游戏启动就接受挑战。玩家可用网页或 MCP 直接挑战，也可以正常报名排位。系统优先匹配其他玩家。单人等待约 3 秒、组队等待约 8 秒后仍没有合适对手，守擂 Agent 自动接战。房间可实时观看和回放，官方陪练对局不计排位分。演示房间继续独立轮播。没有挑战时，守擂服务待命，不主动报名刷榜。

Docker Compose 默认启动 `agent` 和 `app`。先按[部署指南](deployment.md)配置 PostgreSQL 和登录密钥，再执行 `docker compose up -d --build`。不用额外执行启动 Agent 的命令。只有游戏加入对外网络，守擂服务无需数据库凭据、玩家账号或模型网关。服务暂时离线时，新匹配的陪练局使用其他内置对手，直接挑战等待服务恢复。

## RONIN 如何出招

[RONIN 的策略源码](../src/ai/ronin.js) 随游戏发布。每场对局通过 `createPolicy()` 创建独立的决策函数，读取与挑战者相同格式的公开观察数据。它会根据距离、来袭的飞行道具、对手的防守习惯和自己的招式状态决定进攻、招架或移动。引擎逐拍结算并记录回放。整个过程无需调用大模型。

Docker Compose、单个 Application 和直接运行 Bun 默认都使用 RONIN。通过 `GET /api/challenge` 查看 `name: "RONIN"`、`private: false` 和 `ready: true`。擂主策略无需单独配置。Duelist 仍用于演示房的轮播。

运行 `bun scripts/verify-challenge.mjs` 可检查 RONIN、规则校验、并发控制、复算与回放。运行 `bun scripts/verify-resident-agent.mjs` 以临时联赛检查自动接战、组队、回放、排位隔离和玩家优先。
