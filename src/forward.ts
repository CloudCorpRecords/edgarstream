/**
 * edgarstream core: a forwarding client for the hosted
 * MCP server at https://filingfirehose.com/mcp.
 *
 * No data of the upstream service lives on this machine.
 * tools/list is answered from the literal definitions
 * below, which reproduce a live capture of the upstream
 * server word for word (name, title where captured,
 * description and inputSchema exactly as captured). A
 * tools/call travels upstream over a streamable-HTTP
 * JSON-RPC session: an initialize POST, a
 * notifications/initialized POST, then the tools/call
 * POST, carrying the Mcp-Session-Id response header on
 * later requests when the upstream issues one. The
 * session opens lazily on the first forwarded call and
 * is reused for the client's lifetime.
 *
 * The endpoint is pinned to https://filingfirehose.com/mcp
 * and may be replaced with the EDGARSTREAM_MCP_URL
 * environment variable (that override is a labelled
 * reconstruction). The registry record declares NO
 * headers on the remote: no auth header is ever sent,
 * under any environment.
 *
 * A successful upstream result is returned exactly as
 * received, isError flag and extra fields included.
 * Failures — an upstream JSON-RPC error, a non-2xx
 * status, a body that cannot be parsed, or a fetch
 * that throws or times out — become an isError result
 * whose text begins with `edgarstream error:` (that
 * rendering is a labelled reconstruction). Replies may
 * be plain JSON or SSE (`data:` lines); the JSON-RPC
 * message whose id matches the request wins.
 */
import type {
  FetchFn,
  FetchResponseLike,
  ForwardDeps,
  ToolArgs,
  ToolDef,
  ToolResult,
} from "./types.js";

export const VERSION = "0.1.0";

export const DEFAULT_ENDPOINT_URL = "https://filingfirehose.com/mcp";

export const DEFAULT_TIMEOUT_MS = 30000;

export const PROTOCOL_VERSION = "2025-03-26";

/* ------------------------------------------------------------------ */
/* Tool definitions (tools/list literals, verbatim from the live       */
/* capture in harness/fixtures/filingfirehose-tools.json;        */
/* generated programmatically by parsing and re-serialising the        */
/* fixture JSON, never retyped)                                        */
/* ------------------------------------------------------------------ */

export const TOOL_DEFS: ToolDef[] = [
  {
    "description": "Search recent SEC 8-K filings (current report) from the past 72 hours.\n\n    Args:\n        items: Comma-separated 8-K item codes to filter on. Examples: '1.05'\n            (cybersecurity), '5.02' (officer departure), '8.01' (other events),\n            '1.01' (material agreement). Leave None for all 8-Ks.\n        suspected_buried_only: If True, return only filings where our\n            body-text classifier flagged a suspected misclassification —\n            i.e. cyber language under Item 8.01 that should have been 1.05,\n            officer-departure language under 8.01 that should have been 5.02.\n        limit: Max results (1-50, default 25).\n\n    Returns:\n        JSON-formatted list of filings. Each includes: accession_number,\n        company_name, filed_at, filer_reported_items, detected_items,\n        discrepancy_items (in body but not reported), and\n        suspected_buried_events (map of reported→suspected).\n    ",
    "inputSchema": {
      "properties": {
        "items": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Items",
          "description": "The items argument for search_8k_filings. Default: None."
        },
        "suspected_buried_only": {
          "default": false,
          "title": "Suspected Buried Only",
          "type": "boolean",
          "description": "The suspected buried only argument for search_8k_filings. Type: boolean. Default: False."
        },
        "limit": {
          "default": 25,
          "title": "Limit",
          "type": "integer",
          "description": "The limit argument for search_8k_filings. Type: integer. Default: 25."
        }
      },
      "title": "search_8k_filingsArguments",
      "type": "object"
    },
    "name": "search_8k_filings"
  },
  {
    "description": "Search recent SEC Schedule 13D / 13G filings from the past 72 hours.\n\n    Args:\n        activist: Filter to filings tagged with this activist filer name.\n            Substring match, case-insensitive. Examples: 'Saba', 'Starboard',\n            'Icahn', 'Elliott', 'Pershing'.\n        min_percent: Minimum percent of class disclosed.\n        include_amendments: Include 13D/A and 13G/A amendments. Default True.\n        include_passive_13g: Include passive Schedule 13G filings. Default False\n            (only active 13D / 13D/A returned).\n        limit: Max results (1-50, default 25).\n\n    Returns:\n        JSON list of filings with cusip, percent_of_class, aggregate_amount,\n        activist_filers, and an Item 4 purpose excerpt.\n    ",
    "inputSchema": {
      "properties": {
        "activist": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Activist",
          "description": "The activist argument for search_13d_filings. Default: None."
        },
        "min_percent": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Min Percent",
          "description": "The min percent argument for search_13d_filings. Default: None."
        },
        "include_amendments": {
          "default": true,
          "title": "Include Amendments",
          "type": "boolean",
          "description": "The include amendments argument for search_13d_filings. Type: boolean. Default: True."
        },
        "include_passive_13g": {
          "default": false,
          "title": "Include Passive 13G",
          "type": "boolean",
          "description": "The include passive 13g argument for search_13d_filings. Type: boolean. Default: False."
        },
        "limit": {
          "default": 25,
          "title": "Limit",
          "type": "integer",
          "description": "The limit argument for search_13d_filings. Type: integer. Default: 25."
        }
      },
      "title": "search_13d_filingsArguments",
      "type": "object"
    },
    "name": "search_13d_filings"
  },
  {
    "description": "Search recent SEC at-the-market (ATM) equity offerings from the past 72 hours.\n\n    Pulls from S-3 / 424B5 family filings where our parser flagged ATM-offering\n    indicators in the body language.\n\n    Args:\n        sales_agent: Filter by sales agent name (substring, case-insensitive).\n            Examples: 'Cantor Fitzgerald', 'Jefferies', 'Roth Capital',\n            'H.C. Wainwright'.\n        min_shelf_million_usd: Minimum shelf size in millions USD.\n        limit: Max results (1-50, default 25).\n\n    Returns:\n        JSON list with shelf_size_usd, is_atm, sales_agents, use_of_proceeds_excerpt.\n    ",
    "inputSchema": {
      "properties": {
        "sales_agent": {
          "anyOf": [
            {
              "type": "string"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Sales Agent",
          "description": "The sales agent argument for search_atm_offerings. Default: None."
        },
        "min_shelf_million_usd": {
          "anyOf": [
            {
              "type": "number"
            },
            {
              "type": "null"
            }
          ],
          "default": null,
          "title": "Min Shelf Million Usd",
          "description": "The min shelf million usd argument for search_atm_offerings. Default: None."
        },
        "limit": {
          "default": 25,
          "title": "Limit",
          "type": "integer",
          "description": "The limit argument for search_atm_offerings. Type: integer. Default: 25."
        }
      },
      "title": "search_atm_offeringsArguments",
      "type": "object"
    },
    "name": "search_atm_offerings"
  },
  {
    "description": "Fetch one filing by SEC accession number, regardless of recency.\n\n    Useful when an agent has an accession number from a citation or earlier\n    tool call and needs the parsed details.\n\n    Args:\n        accession_number: SEC accession in 'XXXXXXXXXX-YY-NNNNNN' format.\n\n    Returns:\n        JSON for the filing if found in our archive, or {\"found\": false}.\n    ",
    "inputSchema": {
      "properties": {
        "accession_number": {
          "title": "Accession Number",
          "type": "string",
          "description": "The accession number argument for get_filing. Type: string."
        }
      },
      "required": [
        "accession_number"
      ],
      "title": "get_filingArguments",
      "type": "object"
    },
    "name": "get_filing"
  }
];

export const TOOL_NAMES = TOOL_DEFS.map((t) => t.name);

/** Whether `name` belongs to the captured surface. */
export function isKnownTool(name: string): boolean {
  return TOOL_NAMES.includes(name);
}

/* ------------------------------------------------------------------ */
/* Forwarding client                                                   */
/* ------------------------------------------------------------------ */

function errorResult(detail: string): ToolResult {
  return {
    content: [{ type: "text", text: `edgarstream error: ${detail}` }],
    isError: true,
  };
}

function rpcErrorMessage(error: unknown): string {
  if (error !== null && typeof error === "object") {
    const message = (error as { message?: unknown }).message;
    if (typeof message === "string" && message !== "") return message;
    return JSON.stringify(error);
  }
  return String(error);
}

/**
 * Read a JSON-RPC response body, tolerating SSE framing.
 * Returns the message whose id matches `expectedId` when
 * present, otherwise the last parseable message, otherwise
 * null when nothing in the body parses.
 */
export function parseRpcBody(
  text: string,
  expectedId?: number,
): Record<string, unknown> | null {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const candidates: Record<string, unknown>[] = [];
  const tryPush = (payload: string): void => {
    try {
      const parsed: unknown = JSON.parse(payload);
      if (parsed !== null && typeof parsed === "object" && !Array.isArray(parsed)) {
        candidates.push(parsed as Record<string, unknown>);
      }
    } catch {
      // Not a JSON payload; skip this candidate.
    }
  };
  if (trimmed.includes("data:")) {
    for (const line of trimmed.split("\n")) {
      const t = line.trim();
      if (!t.startsWith("data:")) continue;
      const payload = t.slice("data:".length).trim();
      if (payload !== "" && payload !== "[DONE]") tryPush(payload);
    }
  } else {
    tryPush(trimmed);
  }
  if (candidates.length === 0) return null;
  if (expectedId !== undefined) {
    const match = candidates.find((c) => c.id === expectedId);
    if (match !== undefined) return match;
  }
  return candidates[candidates.length - 1];
}

async function defaultFetch(
  url: string,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: string;
    signal?: AbortSignal;
  },
): Promise<FetchResponseLike> {
  return fetch(url, init) as unknown as FetchResponseLike;
}

/**
 * A forwarding client holding a single upstream session,
 * opened lazily on first use and reused from then on
 * (for the process lifetime in the MCP server, or for a
 * single invocation in the CLI).
 */
export class EdgarstreamClient {
  private readonly deps: ForwardDeps;
  private sessionId: string | null = null;
  private ready = false;
  private sessionPromise: Promise<void> | null = null;
  private idCounter = 0;

  constructor(deps: ForwardDeps = {}) {
    this.deps = deps;
  }

  private fetchFn(): FetchFn {
    return this.deps.fetchFn ?? defaultFetch;
  }

  private endpointUrl(): string {
    if (this.deps.url && this.deps.url.trim() !== "") return this.deps.url.trim();
    const raw = (this.deps.env ?? process.env).EDGARSTREAM_MCP_URL;
    if (raw && raw.trim() !== "") return raw.trim();
    return DEFAULT_ENDPOINT_URL;
  }

  private timeoutMs(): number {
    if (typeof this.deps.timeoutMs === "number" && this.deps.timeoutMs > 0) {
      return this.deps.timeoutMs;
    }
    return DEFAULT_TIMEOUT_MS;
  }

  private nextId(): number {
    this.idCounter += 1;
    return this.idCounter;
  }

  private async post(
    body: unknown,
    withSession: boolean,
  ): Promise<FetchResponseLike> {
    // The registry record declares NO headers on the remote:
    // no Authorization (or any other auth) header is ever sent.
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      Accept: "application/json, text/event-stream",
    };
    if (withSession && this.sessionId !== null) {
      headers["Mcp-Session-Id"] = this.sessionId;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs());
    try {
      return await this.fetchFn()(this.endpointUrl(), {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: controller.signal,
      });
    } finally {
      clearTimeout(timer);
    }
  }

  private async ensureSession(): Promise<void> {
    if (this.ready) return;
    if (this.sessionPromise === null) {
      this.sessionPromise = (async () => {
        const initId = this.nextId();
        const initRes = await this.post(
          {
            jsonrpc: "2.0",
            id: initId,
            method: "initialize",
            params: {
              protocolVersion: PROTOCOL_VERSION,
              capabilities: {},
              clientInfo: { name: "edgarstream", version: VERSION },
            },
          },
          false,
        );
        const sessionId = initRes.headers.get("mcp-session-id");
        if (sessionId) this.sessionId = sessionId;
        const initText = await initRes.text();
        const initParsed = parseRpcBody(initText, initId);
        if (initParsed !== null && initParsed.error) {
          throw new Error(rpcErrorMessage(initParsed.error));
        }
        if (initRes.status < 200 || initRes.status >= 300) {
          throw new Error(`HTTP ${initRes.status}`);
        }
        if (initParsed === null && initText.trim() !== "") {
          throw new Error("malformed response");
        }
        const initializedRes = await this.post(
          { jsonrpc: "2.0", method: "notifications/initialized" },
          true,
        );
        try {
          await initializedRes.text();
        } catch {
          // Nothing needed from the notification response body.
        }
        this.ready = true;
      })();
    }
    try {
      await this.sessionPromise;
    } catch (err) {
      this.sessionPromise = null;
      this.sessionId = null;
      throw err;
    }
  }

  /** Forward one tool call; upstream failures come back as isError results. */
  async callTool(name: string, args: ToolArgs): Promise<ToolResult> {
    try {
      await this.ensureSession();
    } catch (err) {
      return errorResult(err instanceof Error ? err.message : String(err));
    }

    const callId = this.nextId();
    let callRes: FetchResponseLike;
    try {
      callRes = await this.post(
        {
          jsonrpc: "2.0",
          id: callId,
          method: "tools/call",
          params: { name, arguments: args ?? {} },
        },
        true,
      );
    } catch (err) {
      return errorResult(
        `request failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }

    const parsed = parseRpcBody(await callRes.text(), callId);
    if (parsed !== null && parsed.error) {
      return errorResult(rpcErrorMessage(parsed.error));
    }
    if (callRes.status < 200 || callRes.status >= 300) {
      return errorResult(`HTTP ${callRes.status}`);
    }
    if (parsed === null) return errorResult("malformed response");
    const result = parsed.result as ToolResult | undefined;
    if (result === undefined || result === null || typeof result !== "object") {
      return errorResult("malformed response");
    }
    // Hand the upstream result back exactly as received.
    return result;
  }
}

/** Build a forwarding client; tests inject a fake fetch and env through deps. */
export function createClient(deps: ForwardDeps = {}): EdgarstreamClient {
  return new EdgarstreamClient(deps);
}

/** One-shot helper: a fresh client for a single call (the CLI path). */
export async function callTool(
  name: string,
  args: ToolArgs,
  deps: ForwardDeps = {},
): Promise<ToolResult> {
  return new EdgarstreamClient(deps).callTool(name, args);
}
