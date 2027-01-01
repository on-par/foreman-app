/** Names such as `GH_TOKEN` or `VENDOR_API_KEY`, but not `MAX_TOKENS`. */
const secretName =
  /(^|_)(TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?|API_?KEY|ACCESS_KEY|PRIVATE_KEY)(_|$)/i;

/** The prefixes that common services put on their tokens, and JWTs. */
const secretValue =
  /\b(gh[opsur]_[A-Za-z0-9]{16,}|github_pat_\w{16,}|(sk|xai|xox[abpr])-[\w-]{16,}|AKIA[A-Z0-9]{16}|eyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]+)/;

/** Whether an environment variable's name says it holds a credential. */
export const isSecretName = (name: string): boolean => secretName.test(name);

/** Whether the text contains something shaped like a token. */
export const hasSecretShape = (text: string): boolean => secretValue.test(text);

/** The text without anything that has the shape of a token. */
export const maskSecrets = (text: string): string =>
  text.replaceAll(new RegExp(secretValue, "g"), "[removed]");
