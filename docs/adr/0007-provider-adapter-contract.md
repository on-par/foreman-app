# 0007. Provider adapter contract

Status: Proposed

## Context
Visibility spans git hosts (GitHub, Azure DevOps Git), trackers (GitHub Issues, Linear, Jira, ADO boards) and CI (GitHub Actions, ADO pipelines and releases). v1 needs only GitHub. The triage design needs, per refresh, one cheap read of PRs with review, check and merge state, plus rate-limit information.

## Decision
- One port family in core, split by capability so a provider implements only what it has:
  ```ts
  interface GitHostProvider {
    id: ProviderId; host: string
    viewer(account: AccountRef): Promise<Viewer>
    listPullRequests(q: PrQuery): Promise<Page<NormalizedPR> & { limit: RateInfo }>
    listChecks(pr: PrRef): Promise<CheckRun[]>
    act(pr: PrRef, action: PrAction): Promise<ActionResult>   // updateBranch | markReady | approve | requestReview | comment | close | merge
  }
  interface TrackerProvider { listIssues(q: IssueQuery): Promise<Page<NormalizedIssue>>; getIssue(ref): Promise<IssueDetail>; comment(ref, body): Promise<void> }
  interface CiProvider { listRuns(ref: PrRef | RepoRef): Promise<WorkflowRun[]>; rerun?(run: RunRef): Promise<void> }
  ```
- GitHub implements all three. Azure DevOps and Linear and Jira come later, one adapter each, mapping to the same normalised types.
- Adapters return normalised types only (`NormalizedPR` carries role, draft, checks state, merge state, review decision, reviewers, updatedAt). Classification happens in core, not in adapters.
- GitHub v1 reads with GraphQL: one request with aliased `search(type: ISSUE)` queries (authored by me, review-requested of me, reviewed by me, and open PRs in the selected repos) returns the ids. The details then load in small batches by id, because a search that also selects them runs into GitHub's time limit. Each node selects `reviewDecision`, `isDraft`, `mergeStateStatus`, `mergeable`, last commit `statusCheckRollup.state`, `reviewRequests`, `latestReviews`, unresolved thread count, `updatedAt`, and `rateLimit { cost remaining resetAt }`.
- **Required checks:** the batch query reads `statusCheckRollup` contexts with `isRequired`, which needs the PR's own id, so "required checks failing" (the Broken signal) comes with the details and needs no call per PR; non-required failures are shown as a chip but do not make a PR Broken. The exact `isRequired` arguments are confirmed against the live schema in the GitHub adapter issue, along with the added query cost. **Behind main** is `mergeStateStatus` BEHIND; conflicts are DIRTY. `mergeable` may be UNKNOWN right after a push; treat as unknown and re-poll.
- Rate limits: GitHub gives 5,000 points per hour per user for GraphQL (https://docs.github.com/en/graphql/overview/rate-limits-and-query-limits-for-the-graphql-api). Every response reports `cost` and `remaining`. Poll every 60 s while focused, 5 min while blurred, never while hidden. Below 10% remaining, slow to 5 min. On a primary or secondary limit, stop, show the stale list with its age and a retry countdown, and honour `Retry-After`. A core test asserts the scheduler's behaviour; M1 measures real query cost and records it in the issue.
- **Merge** is a first-class action: `act(pr, { type: "merge", expectedHeadSha })` runs `gh pr merge <number> --repo <owner>/<repo> --squash --match-head-commit <expectedHeadSha>` with the profile's `GH_CONFIG_DIR`. Squash is the only method in v1. Never `--admin`, never `--auto`, never branch deletion by default; if GitHub refuses (required checks or reviews missing, merge queue, branch protection) the app shows GitHub's reason and does nothing else. `expectedHeadSha` is the head the user saw when they confirmed, so a PR that changed after the user looked fails with "The PR changed since you looked. Refresh and check again." The action is offered only on rows classified ready to merge (approved, or GitHub requires no review and nobody asked for changes; required checks passing, no conflict, not draft). Without the second case nobody could merge in a repo with one person, because GitHub does not let authors approve their own PR. A confirmation showing title, short SHA, checks and review state is required every time, including for agents (ADR 0016).
- Review requests include teams you belong to, through GitHub's own `review-requested:@me` search. CODEOWNERS files are not parsed in v1.
- Webhooks are for Foreman web only. The desktop app polls.

## Consequences
- Merging from the app is possible but guarded: one method, one SHA, one confirmation, no bypass flags.
- Adding Azure DevOps is a new adapter, not a core change, as long as it fits the normalised model; where it does not (ADO work items versus issues), the model grows in core first.
- Reading `isRequired` for every context raises query cost; the adapter issue measures it and, if needed, pages contexts rather than dropping the signal.
- Search results cap at 1,000 per query; very large repo sets need paging by repo group. Out of scope for v1.
