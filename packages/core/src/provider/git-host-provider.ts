import type { NormalizedPR, Viewer } from "../model";

export type ProviderId = "github";

export type RepoRef = NormalizedPR["repo"];

export interface Page<T> {
  items: readonly T[];
  nextCursor: string | null;
}

/** What a request cost and what is left until `resetAt` (ISO 8601). */
export interface RateInfo {
  cost: number;
  limit: number;
  remaining: number;
  resetAt: string;
}

export interface PrQuery {
  /** Every open PR in these is listed, besides the ones the viewer is part of. */
  repos: readonly RepoRef[];
  /** `nextCursor` of the page before. Left out for the first page. */
  cursor?: string;
}

/**
 * Reads pull requests for one account (ADR 0007). The adapter is created with
 * the account's profile, and rejects with `ProviderError`. Writes go through the
 * action service, never through this port.
 */
export interface GitHostProvider {
  id: ProviderId;
  host: string;
  viewer(): Promise<Viewer>;
  /**
   * The repos the viewer owns or works in, the most recently pushed first. Only
   * a first page, without archived repos and those without issues.
   */
  listRepositories(): Promise<readonly RepoRef[]>;
  listPullRequests(
    query: PrQuery,
  ): Promise<Page<NormalizedPR> & { limit: RateInfo }>;
}
