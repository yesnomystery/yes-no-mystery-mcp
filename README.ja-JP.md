# YesNoMystery MCP サーバー（ウミガメのスープ / 水平思考クイズ）

**[公式サイト](https://www.lateralthinkingpuzzles.org/ja)** | **[問題一覧](https://www.lateralthinkingpuzzles.org/ja/puzzle)** | **[コミュニティ問題](https://www.lateralthinkingpuzzles.org/ja/community)** | [English](./README.md) | [简体中文](./README.zh-CN.md)

Claude や Cursor などの MCP 対応クライアントから、**12 言語・1,000 問以上の公式ウミガメのスープ＆公開 UGC 問題**を検索・推理できる公式 MCP サーバーです。

## 主な機能

- **全公開問題の検索・絞り込み（`ynm_search_puzzles`）**：言語、カテゴリ、難易度（1〜3）、タグ、キーワード検索、ランダム出題に対応（解答は含まれません）。
- **進行度とヒント確認（`ynm_get_puzzle`）**：問題文、目標質問リスト、現在の進行度（`0–120`、100 以上で無料公開）、解放済みヒント、解答公開クレジット数を確認できます。
- **履歴あり／なし質問（`ynm_ask_question`）**：会話履歴を含めた文脈判定（`include_history: true`）と単発判定（`false`）を選択可能（1 問 2 クレジット、登録不要で 50 体験クレジット付与）。
- **Web 版と同じダイナミック解答公開（`ynm_reveal_solution`）**：進行度 0 で 20/30/40 クレジット、80 以上で 1 クレジット、**100 以上で無料（0 クレジット）**。

## 設定方法

### ローカル `stdio`（`npx`）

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

### リモート Streamable HTTP

```text
https://www.lateralthinkingpuzzles.org/api/mcp
```

## ライセンス

MIT — [LICENSE](./LICENSE) をご確認ください。
