import type { IssueDetail, IssueRef, NormalizedIssue } from "./model";

export interface IssueQuery {
  repo: IssueRef["repo"];
  /** `nextCursor` of the page before. Left out for the first page. */
  cursor?: string;
}

export interface IssuePage {
  items: readonly NormalizedIssue[];
  /** Every open issue in the repo, on this page or not. */
  totalCount: number;
  nextCursor: string | null;
}

/** Reads and comments on issues, whichever tracker they live in (ADR 0007). */
export interface TrackerProvider {
  listIssues(query: IssueQuery): Promise<IssuePage>;
  getIssue(ref: IssueRef): Promise<IssueDetail>;
  comment(ref: IssueRef, body: string): Promise<void>;
}
