#!/usr/bin/env node
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import * as z from 'zod/v4';
import { PACKAGE_VERSION, requestMcpApi } from './api.js';

const PUZZLE_CATEGORIES = [
  'black_stories',
  'fun_comedy',
  'psychological',
  'logic_puzzle',
  'mind_benders',
] as const;

const PUZZLE_TAGS = [
  'plot_twist',
  'creepy_afterthought',
  'tragic_ending',
  'unique_perspective',
  'heartwarming_twist',
  'identity_twist',
  'crime',
  'family',
  'workplace',
  'animal',
  'campus',
  'vehicle',
  'gore_violent',
  'supernatural',
  'mental_disorder',
  'urban_legend',
  'rules_horror',
  'fairy_tale_remake',
  'medical_oddity',
  'sci_fi',
  'physics_chemistry',
  'wordplay',
  'trivia',
  'beginner_friendly',
  'hardcore_puzzle',
  'classic_must_play',
  'true_story',
] as const;

const VALID_ANSWERS = [
  'yes',
  'no',
  'unknown',
  'partial_ok',
  'irrelevant',
  'needs_rephrase',
] as const;

const MAX_LOCAL_HISTORY_TURNS = 20;

interface HistoryTurn {
  question: string;
  answer: (typeof VALID_ANSWERS)[number];
}

const localHistoryByPuzzleKey = new Map<string, HistoryTurn[]>();

function historyKey(puzzleId: string, source?: 'official' | 'ugc'): string {
  return `${source ?? 'any'}:${puzzleId.trim()}`;
}

function readLocalHistory(
  puzzleId: string,
  source?: 'official' | 'ugc'
): HistoryTurn[] {
  return (
    localHistoryByPuzzleKey.get(historyKey(puzzleId, source)) ??
    localHistoryByPuzzleKey.get(historyKey(puzzleId, undefined)) ??
    []
  );
}

function appendLocalHistory(params: {
  requestedPuzzleId: string;
  requestedSource?: 'official' | 'ugc';
  resolvedPuzzleId?: string;
  resolvedSlug?: string;
  resolvedSource?: 'official' | 'ugc';
  turn: HistoryTurn;
  baseHistory: HistoryTurn[];
}): void {
  const next = [...params.baseHistory, params.turn].slice(
    -MAX_LOCAL_HISTORY_TURNS
  );
  const keys = new Set<string>([
    historyKey(params.requestedPuzzleId, params.requestedSource),
    historyKey(params.requestedPuzzleId, undefined),
  ]);
  if (params.resolvedPuzzleId) {
    keys.add(historyKey(params.resolvedPuzzleId, params.resolvedSource));
    keys.add(historyKey(params.resolvedPuzzleId, undefined));
  }
  if (params.resolvedSlug) {
    keys.add(historyKey(params.resolvedSlug, params.resolvedSource));
    keys.add(historyKey(params.resolvedSlug, undefined));
  }
  for (const key of keys) {
    localHistoryByPuzzleKey.set(key, next);
  }
}

function clearLocalHistory(
  puzzleId: string,
  source?: 'official' | 'ugc'
): void {
  localHistoryByPuzzleKey.delete(historyKey(puzzleId, source));
  localHistoryByPuzzleKey.delete(historyKey(puzzleId, undefined));
}

function jsonTextResult(payload: unknown, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(payload, null, 2),
      },
    ],
  };
}

function errorMessageResult(message: string) {
  return jsonTextResult({ ok: false, message }, true);
}

const SearchPuzzlesInput = z.object({
  locale: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .optional()
    .describe(
      'Puzzle language code (en, zh, zh-TW, ja, ko, de, es, fr, it, pt, ru, th). Also accepts zh-CN, en-US, ja-JP.'
    ),
  source: z
    .enum(['all', 'official', 'ugc'])
    .default('all')
    .describe('Filter by source: all (official + public UGC), official, or ugc'),
  category: z
    .enum(PUZZLE_CATEGORIES)
    .optional()
    .describe('Optional puzzle category filter'),
  difficulty: z
    .number()
    .int()
    .min(1)
    .max(3)
    .optional()
    .describe('Difficulty tier: 1 (easy), 2 (medium), 3 (hard)'),
  tags: z
    .array(z.enum(PUZZLE_TAGS))
    .max(10)
    .optional()
    .describe('Filter puzzles that contain all specified tags'),
  query: z
    .string()
    .trim()
    .min(1)
    .max(100)
    .optional()
    .describe('Case-insensitive keyword search on title and scenario'),
  random: z
    .boolean()
    .default(false)
    .describe('When true, return random matching puzzles'),
  limit: z
    .number()
    .int()
    .min(1)
    .max(50)
    .optional()
    .describe('Max puzzles to return (default 15, or 3 when random=true)'),
  offset: z
    .number()
    .int()
    .min(0)
    .default(0)
    .describe('Pagination offset (ignored when random=true)'),
});

const GetPuzzleInput = z.object({
  puzzle_id: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .describe('Official puzzle ID/slug or public UGC puzzle UUID/slug'),
  locale: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .optional()
    .describe('Puzzle language code (defaults to en)'),
  source: z
    .enum(['official', 'ugc'])
    .optional()
    .describe('Optional explicit source hint: official or ugc'),
});

const HistoryTurnInput = z.object({
  question: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .describe('A prior yes/no question asked by the player'),
  answer: z
    .enum(VALID_ANSWERS)
    .describe('The referee answer returned for that question'),
});

const AskQuestionInput = z.object({
  puzzle_id: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .describe('Official puzzle ID/slug or public UGC puzzle UUID/slug'),
  question: z
    .string()
    .trim()
    .min(1)
    .max(500)
    .describe('Yes/no deduction question or hypothesis to ask the AI host'),
  locale: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .optional()
    .describe('Language code for the puzzle and AI judgment (defaults to en)'),
  source: z
    .enum(['official', 'ugc'])
    .optional()
    .describe('Optional explicit source hint: official or ugc'),
  include_history: z
    .boolean()
    .default(true)
    .describe(
      'Whether to include prior Q&A history when judging this question (default true)'
    ),
  history: z
    .array(HistoryTurnInput)
    .max(40)
    .optional()
    .describe(
      'Optional explicit Q&A turns; when omitted and include_history=true, local session history is used automatically'
    ),
  reset_history: z
    .boolean()
    .default(false)
    .describe('When true, clear cached local session history for this puzzle before asking'),
});

const RevealSolutionInput = z.object({
  puzzle_id: z
    .string()
    .trim()
    .min(1)
    .max(128)
    .describe('Official puzzle ID/slug or public UGC puzzle UUID/slug'),
  locale: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .optional()
    .describe('Puzzle language code (defaults to en)'),
  source: z
    .enum(['official', 'ugc'])
    .optional()
    .describe('Optional explicit source hint: official or ugc'),
});

export function createServer(): McpServer {
  const server = new McpServer(
    {
      name: 'yes-no-mystery-mcp',
      version: PACKAGE_VERSION,
    },
    {
      capabilities: {
        tools: {},
      },
    }
  );

  server.registerTool(
    'ynm_search_puzzles',
    {
      title: 'Search Lateral Thinking Puzzles',
      description:
        'Search and filter official YesNoMystery puzzles and public password-free community (UGC) turtle soup mysteries across 12 languages. Never returns solutions. Supports filtering by locale, source, category, difficulty (1=easy, 2=medium, 3=hard), tags, keyword query, or random sampling.',
      inputSchema: SearchPuzzlesInput,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const res = await requestMcpApi('/puzzles', {
          method: 'GET',
          query: {
            locale: args.locale,
            source: args.source,
            category: args.category,
            difficulty: args.difficulty,
            tags: args.tags?.length ? args.tags.join(',') : undefined,
            query: args.query,
            random: args.random,
            limit: args.limit,
            offset: args.offset,
          },
        });
        return jsonTextResult(res.data, !res.ok);
      } catch (error) {
        return errorMessageResult(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  );

  server.registerTool(
    'ynm_get_puzzle',
    {
      title: 'Get Puzzle Details & Progress',
      description:
        'Fetch one lateral thinking puzzle scenario, investigation question targets, your current progress (0–120 scale; reaching 100 unlocks free solution reveal), unlocked clues so far, and the current credit price to reveal the solution.',
      inputSchema: GetPuzzleInput,
      annotations: {
        readOnlyHint: true,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const res = await requestMcpApi('/puzzles', {
          method: 'GET',
          query: {
            id: args.puzzle_id,
            locale: args.locale,
            source: args.source,
          },
        });
        const isError = !res.ok || res.data.ok === false;
        return jsonTextResult(res.data, isError);
      } catch (error) {
        return errorMessageResult(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  );

  server.registerTool(
    'ynm_ask_question',
    {
      title: 'Ask Yes/No Question',
      description:
        'Ask the YesNoMystery AI host a yes/no deduction question for a puzzle (costs 2 trial credits; 50 free trial credits per anonymous client). Set include_history=true (default) to keep Q&A context across turns, or include_history=false to judge standalone.',
      inputSchema: AskQuestionInput,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: false,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        if (args.reset_history) {
          clearLocalHistory(args.puzzle_id, args.source);
        }

        const includeHistory = args.include_history !== false;
        const effectiveHistory = includeHistory
          ? (args.history ?? readLocalHistory(args.puzzle_id, args.source))
          : [];

        const res = await requestMcpApi('/ask', {
          method: 'POST',
          body: {
            puzzle_id: args.puzzle_id,
            question: args.question,
            locale: args.locale,
            source: args.source,
            include_history: includeHistory,
            ...(includeHistory && effectiveHistory.length > 0
              ? { history: effectiveHistory }
              : {}),
          },
        });

        const isError = !res.ok || res.data.ok === false;

        if (
          !isError &&
          typeof res.data.answer === 'string' &&
          (VALID_ANSWERS as readonly string[]).includes(res.data.answer)
        ) {
          appendLocalHistory({
            requestedPuzzleId: args.puzzle_id,
            requestedSource: args.source,
            resolvedPuzzleId:
              typeof res.data.puzzleId === 'string'
                ? res.data.puzzleId
                : undefined,
            resolvedSlug:
              typeof res.data.slug === 'string' ? res.data.slug : undefined,
            resolvedSource:
              res.data.source === 'official' || res.data.source === 'ugc'
                ? res.data.source
                : undefined,
            baseHistory: effectiveHistory,
            turn: {
              question: args.question,
              answer: res.data.answer as HistoryTurn['answer'],
            },
          });
        }

        return jsonTextResult(res.data, isError);
      } catch (error) {
        return errorMessageResult(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  );

  server.registerTool(
    'ynm_reveal_solution',
    {
      title: 'Reveal Puzzle Solution',
      description:
        'Reveal the full solution and all clues for a puzzle using the same dynamic credit pricing as the website (20/30/40 credits at 0 progress, 1 credit at progress >= 80, and 0 credits FREE once progress reaches 100). Idempotent if already revealed.',
      inputSchema: RevealSolutionInput,
      annotations: {
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async (args) => {
      try {
        const res = await requestMcpApi('/reveal', {
          method: 'POST',
          body: {
            puzzle_id: args.puzzle_id,
            locale: args.locale,
            source: args.source,
          },
        });
        const isError = !res.ok || res.data.ok === false;
        return jsonTextResult(res.data, isError);
      } catch (error) {
        return errorMessageResult(
          error instanceof Error ? error.message : String(error)
        );
      }
    }
  );

  return server;
}

serveStdio(createServer);
console.error(`yes-no-mystery-mcp v${PACKAGE_VERSION} running on stdio`);
