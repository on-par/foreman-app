/** Links the app may hand to the system browser: https, with no credentials. */
export function isAllowedExternalUrl(url: string): boolean {
  const parsed = URL.parse(url);
  return (
    parsed?.protocol === "https:" &&
    parsed.username === "" &&
    parsed.password === ""
  );
}

/** True when both URLs are the same document, ignoring query and hash. */
export function isSameDocument(url: string, documentUrl: string): boolean {
  const a = URL.parse(url);
  const b = URL.parse(documentUrl);
  return (
    a !== null &&
    b !== null &&
    a.protocol === b.protocol &&
    a.host === b.host &&
    a.pathname === b.pathname
  );
}
