import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const CANONICAL_SITE_URL = 'https://www.lateralthinkingpuzzles.org';
export const DEFAULT_API_BASE_URL = `${CANONICAL_SITE_URL}/api/mcp`;
export const PACKAGE_VERSION = '1.0.0';
export const USER_AGENT = `yes-no-mystery-mcp/${PACKAGE_VERSION} (+${CANONICAL_SITE_URL})`;

const CLIENT_ID_PATTERN = /^[a-zA-Z0-9_-]{8,64}$/;

function resolveApiBaseUrl(): string {
  const raw = process.env.YES_NO_MYSTERY_API_BASE_URL?.trim();
  return (raw || DEFAULT_API_BASE_URL).replace(/\/+$/, '');
}

function resolveTimeoutMs(): number {
  const parsed = Number(process.env.YES_NO_MYSTERY_TIMEOUT_MS ?? '45000');
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 45_000;
}

let cachedClientId: string | null = null;

export function getOrCreateClientId(): string {
  if (cachedClientId) {
    return cachedClientId;
  }

  const envClientId = process.env.YES_NO_MYSTERY_CLIENT_ID?.trim();
  if (envClientId && CLIENT_ID_PATTERN.test(envClientId)) {
    cachedClientId = envClientId;
    return cachedClientId;
  }

  const configDir = path.join(os.homedir(), '.yes-no-mystery-mcp');
  const idPath = path.join(configDir, 'client-id');

  try {
    if (fs.existsSync(idPath)) {
      const existing = fs.readFileSync(idPath, 'utf8').trim();
      if (CLIENT_ID_PATTERN.test(existing)) {
        cachedClientId = existing;
        return cachedClientId;
      }
    }

    const generated = `ynm_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
    fs.mkdirSync(configDir, { recursive: true });
    fs.writeFileSync(idPath, `${generated}\n`, 'utf8');
    cachedClientId = generated;
    return cachedClientId;
  } catch {
    cachedClientId = `ynm_${randomUUID().replaceAll('-', '').slice(0, 24)}`;
    return cachedClientId;
  }
}

export interface ApiJsonResponse {
  status: number;
  ok: boolean;
  data: Record<string, unknown>;
}

export async function requestMcpApi(
  routePath: string,
  options: {
    method: 'GET' | 'POST';
    query?: Record<string, string | number | boolean | undefined>;
    body?: unknown;
  }
): Promise<ApiJsonResponse> {
  const baseUrl = resolveApiBaseUrl();
  const timeoutMs = resolveTimeoutMs();
  const url = new URL(`${baseUrl}${routePath}`);

  if (options.query) {
    for (const [key, value] of Object.entries(options.query)) {
      if (value === undefined) continue;
      url.searchParams.set(key, String(value));
    }
  }

  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': USER_AGENT,
    'X-MCP-Client-Id': getOrCreateClientId(),
  };

  if (options.method === 'POST') {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    method: options.method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const rawText = await response.text();
  let parsed: unknown = null;

  if (rawText.length > 0) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      throw new Error(
        `Expected JSON from ${url.pathname}, received HTTP ${response.status}`
      );
    }
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(
      `Invalid response payload from ${url.pathname} (HTTP ${response.status})`
    );
  }

  return {
    status: response.status,
    ok: response.ok,
    data: parsed as Record<string, unknown>,
  };
}
