import type { ProfileId } from "../profiles";
import type { TriageUiState } from "../triage";

/** Keeps the triage screen's state, separately for each profile (ADR 0011). */
export interface UiStateStore {
  /** The defaults for a profile that has saved nothing. */
  get(profileId: ProfileId): Promise<TriageUiState>;
  /** Returns the whole state after the change. */
  set(
    profileId: ProfileId,
    patch: Partial<TriageUiState>,
  ): Promise<TriageUiState>;
}
