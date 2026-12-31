import type { ProviderFailure } from "@foreman-app/core";

export type Headers = Readonly<Partial<Record<string, string>>>;

/** GitHub asks for this pause when it does not name one itself. */
const DEFAULT_PAUSE_MS = 60_000;

const network =
  /error connecting to|dial tcp|no such host|connection re(fused|set)|network is unreachable|i\/o timeout|timed out|Timeout exceeded|TLS handshake|\bEOF\b|HTTP 50[234]\b/i;
const rateLimited = /API rate limit|secondary rate limit|HTTP 429\b/i;
const ssoRequired = /SAML enforcement|\bSAML SSO\b/i;
const notLoggedIn = /HTTP 401\b|\bgh auth login\b/;

function retryAt(headers: Headers): string {
  const pause = Number(headers["retry-after"]);
  if (pause > 0) return new Date(Date.now() + pause * 1000).toISOString();
  const reset = Number(headers["x-ratelimit-reset"]);
  if (headers["x-ratelimit-remaining"] === "0" && reset > 0)
    return new Date(reset * 1000).toISOString();
  return new Date(Date.now() + DEFAULT_PAUSE_MS).toISOString();
}

/** Where the user lets the login into the organization. */
function ssoUrl(text: string, host: string): string | null {
  const url = /https:\/\/[^\s;,"']+\/sso\?[^\s;,"']+/.exec(text)?.[0];
  return url?.startsWith(`https://${host}/`) ? url : null;
}

/** Maps what `gh` wrote to stderr to a typed failure (ADR 0008). */
export function toFailure(
  stderr: string,
  headers: Headers,
  host: string,
): ProviderFailure {
  if (rateLimited.test(stderr))
    return { code: "rateLimited", retryAt: retryAt(headers) };
  if (ssoRequired.test(stderr))
    return {
      code: "ssoRequired",
      url: ssoUrl(`${headers["x-github-sso"] ?? ""} ${stderr}`, host),
    };
  if (notLoggedIn.test(stderr)) return { code: "notLoggedIn" };
  return { code: network.test(stderr) ? "network" : "failed" };
}
