import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  Client,
  StreamableHTTPClientTransport,
} from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');
const apiBaseUrl = (
  process.env.YES_NO_MYSTERY_API_BASE_URL ?? 'http://localhost:3000/api/mcp'
).replace(/\/+$/, '');

function parseToolJson(result: Awaited<ReturnType<Client['callTool']>>) {
  const first = result.content?.[0];
  assert.ok(first && first.type === 'text', 'Expected text content from tool');
  return JSON.parse(first.text) as Record<string, unknown>;
}

async function verifyToolsAndReadFlow(client: Client, label: string) {
  const { tools } = await client.listTools();
  const names = tools.map((tool) => tool.name);
  assert.deepEqual(names, [
    'ynm_search_puzzles',
    'ynm_get_puzzle',
    'ynm_ask_question',
    'ynm_reveal_solution',
  ]);

  const searchEn = parseToolJson(
    await client.callTool({
      name: 'ynm_search_puzzles',
      arguments: { locale: 'en', limit: 3 },
    })
  );
  assert.equal(searchEn.locale, 'en');
  assert.ok(Array.isArray(searchEn.puzzles) && searchEn.puzzles.length > 0);
  const serializedEn = JSON.stringify(searchEn);
  assert.ok(!serializedEn.includes('"solution"'));

  const searchJa = parseToolJson(
    await client.callTool({
      name: 'ynm_search_puzzles',
      arguments: { locale: 'ja', difficulty: 1, limit: 2 },
    })
  );
  assert.equal(searchJa.locale, 'ja');
  assert.ok(Array.isArray(searchJa.puzzles) && searchJa.puzzles.length > 0);

  const detail = parseToolJson(
    await client.callTool({
      name: 'ynm_get_puzzle',
      arguments: { puzzle_id: 'turtle-soup-story', locale: 'en' },
    })
  );
  assert.equal(detail.ok, true);
  assert.equal(detail.slug, 'turtle-soup-story');
  assert.equal(typeof detail.currentAnswerPrice, 'number');
  assert.ok(!('solution' in detail));

  console.error(`✅ [${label}] listTools + search (en/ja) + get_puzzle passed`);
}

async function main() {
  // 1) Verify local stdio MCP package -> local HTTP thin API routes
  const stdioClient = new Client({
    name: 'ynm-smoke-stdio',
    version: '1.0.0',
  });
  const stdioTransport = new StdioClientTransport({
    command: 'node',
    args: [path.join(repoRoot, 'dist/index.js')],
    env: {
      ...process.env,
      YES_NO_MYSTERY_API_BASE_URL: apiBaseUrl,
    },
  });

  await stdioClient.connect(stdioTransport);
  try {
    await verifyToolsAndReadFlow(stdioClient, 'stdio');
  } finally {
    await stdioClient.close();
  }

  // 2) Verify remote Streamable HTTP /api/mcp directly
  const httpClient = new Client({
    name: 'ynm-smoke-http',
    version: '1.0.0',
  });
  const httpTransport = new StreamableHTTPClientTransport(new URL(apiBaseUrl));
  await httpClient.connect(httpTransport);
  try {
    await verifyToolsAndReadFlow(httpClient, 'streamable-http');
  } finally {
    await httpClient.close();
  }
}

main().catch((error) => {
  console.error('❌ MCP smoke test failed:', error);
  process.exit(1);
});
