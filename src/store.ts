import { Redis } from "@upstash/redis";
import { env } from "./config.js";
import type { Doc } from "./ledger.js";
import type { FeedEvent } from "./types.js";

/**
 * Where the ledger lives. One JSON document per buyer, changed only by
 * compare-and-set, so two requests can never both win the same units.
 */
export interface Store {
  kind: "memory" | "upstash";
  get(accountId: string): Promise<Doc | null>;
  /** Writes `doc` only if the stored version is still `expectedV`. `doc.v` must be `expectedV + 1`. */
  cas(accountId: string, expectedV: number, doc: Doc): Promise<boolean>;
  pushFeed(accountId: string, ev: FeedEvent): Promise<void>;
  feed(accountId: string, limit: number): Promise<FeedEvent[]>;
  setTabIndex(tabId: string, accountId: string): Promise<void>;
  getTabIndex(tabId: string): Promise<string | null>;
}

const FEED_KEEP = 80;

class MemoryStore implements Store {
  kind = "memory" as const;
  private docs = new Map<string, string>();
  private feeds = new Map<string, FeedEvent[]>();
  private index = new Map<string, string>();

  async get(id: string) {
    const raw = this.docs.get(id);
    return raw ? (JSON.parse(raw) as Doc) : null;
  }
  async cas(id: string, expectedV: number, doc: Doc) {
    const raw = this.docs.get(id);
    const curV = raw ? (JSON.parse(raw) as Doc).v : 0;
    if (curV !== expectedV) return false;
    this.docs.set(id, JSON.stringify(doc));
    return true;
  }
  async pushFeed(id: string, ev: FeedEvent) {
    const list = this.feeds.get(id) ?? [];
    list.unshift(ev);
    if (list.length > FEED_KEEP) list.length = FEED_KEEP;
    this.feeds.set(id, list);
  }
  async feed(id: string, limit: number) {
    return (this.feeds.get(id) ?? []).slice(0, limit);
  }
  async setTabIndex(tabId: string, accountId: string) {
    this.index.set(tabId, accountId);
  }
  async getTabIndex(tabId: string) {
    return this.index.get(tabId) ?? null;
  }
}

// Compare-and-set in one atomic Redis script: the version inside the stored
// JSON must match before the new document replaces it.
const CAS_SCRIPT = `
local cur = redis.call('GET', KEYS[1])
local curv = 0
if cur then curv = cjson.decode(cur)['v'] end
if curv ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
return 1
`;

class UpstashStore implements Store {
  kind = "upstash" as const;
  private redis: Redis;
  constructor(url: string, token: string) {
    // Keep values as raw strings: the script reads the JSON itself.
    this.redis = new Redis({ url, token, automaticDeserialization: false });
  }
  private k(id: string) {
    return `tab:acct:${id}`;
  }
  async get(id: string) {
    const raw = await this.redis.get<string>(this.k(id));
    return raw ? (JSON.parse(raw) as Doc) : null;
  }
  async cas(id: string, expectedV: number, doc: Doc) {
    const ok = await this.redis.eval(CAS_SCRIPT, [this.k(id)], [String(expectedV), JSON.stringify(doc)]);
    return Number(ok) === 1;
  }
  async pushFeed(id: string, ev: FeedEvent) {
    const key = `tab:feed:${id}`;
    const p = this.redis.pipeline();
    p.lpush(key, JSON.stringify(ev));
    p.ltrim(key, 0, FEED_KEEP - 1);
    await p.exec();
  }
  async feed(id: string, limit: number) {
    const rows = await this.redis.lrange<string>(`tab:feed:${id}`, 0, limit - 1);
    return rows.map((r) => (typeof r === "string" ? (JSON.parse(r) as FeedEvent) : (r as FeedEvent)));
  }
  async setTabIndex(tabId: string, accountId: string) {
    await this.redis.set(`tab:idx:${tabId}`, accountId);
  }
  async getTabIndex(tabId: string) {
    return (await this.redis.get<string>(`tab:idx:${tabId}`)) ?? null;
  }
}

let store: Store | null = null;

export function getStore(): Store {
  if (!store) {
    const url = env.upstashUrl();
    const token = env.upstashToken();
    store = url && token ? new UpstashStore(url, token) : new MemoryStore();
  }
  return store;
}

/** For tests: start from an empty in-memory store. */
export function useMemoryStore(): Store {
  store = new MemoryStore();
  return store;
}
