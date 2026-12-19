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

默认守擂者为项目内的 Duelist。运营方可以把自己的 ES 模块放到站点源码、公开静态目录和容器构建上下文之外，以只读方式挂载，给服务进程设置 `AFL_CHAMPION_MODULE` 为模块绝对路径。模块导出 `createPolicy()`，每局创建只读公开 observation 的同步决策函数。此部署预留给 RONIN，未配置时页面明确标示为陪练。只允许运营方设置路径。单机预览可设置 `AFL_BIND=127.0.0.1` 与独立的 `AFL_DATA_DIR`。

运行 `bun scripts/verify-challenge.mjs` 可检查公开陪练、规则校验、并发控制、复算与回放。
