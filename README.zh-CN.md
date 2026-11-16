# YesNoMystery MCP 服务器（汤问 AI 海龟汤）

**[汤问官网](https://www.lateralthinkingpuzzles.org/zh)** | **[全部海龟汤题库](https://www.lateralthinkingpuzzles.org/zh/puzzle)** | **[玩家创作广场](https://www.lateralthinkingpuzzles.org/zh/community)** | [English](./README.md) | [日本語](./README.ja-JP.md)

让 Claude、Cursor 等支持 MCP 的 AI 客户端直接搜索并游玩 **12 种语言、1000+ 道官方与公开玩家创作（UGC）海龟汤谜题**。

## 核心能力

- **全量公开题库检索（`ynm_search_puzzles`）**：覆盖官方题库与已公开、无密码的玩家创作题；支持按语言、分类、难度（1 简单 / 2 中等 / 3 困难）、标签、关键词筛选或随机抽题，绝不提前泄露汤底。
- **实时线索与进度（`ynm_get_puzzle`）**：查看汤面、问题目标清单、已解锁线索文本、当前进度（`0–120`，达 `100` 免费揭晓）与当前看答案所需积分。
- **支持上下文的是非提问（`ynm_ask_question`）**：支持携带历史对话上下文（默认 `include_history: true`）或关闭历史独立判题（`include_history: false`），每问消耗 2 试玩积分（免登录默认赠送 50 试玩积分）。
- **与官网一致的动态看答案规则（`ynm_reveal_solution`）**：0 进度按难度消耗 20 / 30 / 40 积分，进度 `>= 80` 仅需 1 积分，进度 **`>= 100` 免费查看**。

## 快速配置

### 方式一：本地 `stdio`（`npx` 免安装）

```json
{
  "mcpServers": {
    "yes-no-mystery": {
      "command": "npx",
      "args": ["-y", "yes-no-mystery-mcp"]
    }
  }
}
```

### 方式二：远程 Streamable HTTP

```text
https://www.lateralthinkingpuzzles.org/api/mcp
```

## 开源协议

MIT，见 [LICENSE](./LICENSE)。
