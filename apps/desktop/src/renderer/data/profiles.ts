import type {
  ConnectFailure,
  DeviceCode,
  ProfileId,
  ProfileSummary,
} from "@foreman-app/core";
import type { ConnectPanelProps } from "@foreman-app/ui";
import { useEffect, useRef, useState } from "react";
import { errorCode, log } from "../../shared/log";
import { detectEnv, useEnv } from "./env";

export interface ProfilesData {
  profiles: readonly ProfileSummary[];
  active: ProfileSummary | null;
  setActive: (id: ProfileId) => void;
  /** Opens the connect panel, to add an account or to sign in again. */
  startConnect: () => void;
  /** The connect panel, or null while there is nothing to ask. */
  connect: ConnectPanelProps | null;
}

/** What the user started in the connect panel. */
interface Attempt {
  kind: "adopt" | "connect";
  /** The profile that signs in, once it exists. */
  profileId: ProfileId | null;
  code: DeviceCode | null;
}

const { foreman } = window;

const isSignedOut = (profile: ProfileSummary | null) =>
  profile?.status === "signedOut" || profile?.status === "expired";

const copy = (text: string) => {
  navigator.clipboard.writeText(text).catch((error: unknown) => {
    log("warn", "clipboard.write", errorCode(error));
  });
};

const warn = (id: string) => (error: unknown) =>
  log("warn", id, errorCode(error));

/** The user's profiles, and the panel that connects them to GitHub. */
export function useProfiles(): ProfilesData {
  const { gh } = useEnv();
  /** Null while they load. */
  const [profiles, setProfiles] = useState<readonly ProfileSummary[] | null>(
    null,
  );
  /** `add` asks for one more account, although the active one is signed out. */
  const [asked, setAsked] = useState<"connect" | "add" | null>(null);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [failure, setFailure] = useState<ConnectFailure["code"] | null>(null);
  /** Counts attempts, so one the user gave up changes nothing afterwards. */
  const newest = useRef(0);

  useEffect(() => {
    const unsubscribe = [
      foreman.on("profiles:changed", setProfiles),
      foreman.on("profiles:deviceCode", (code) => {
        setAttempt((current) =>
          current?.profileId === code.profileId
            ? { ...current, code }
            : current,
        );
      }),
    ];
    foreman.invoke("profiles:list").then(setProfiles, (error: unknown) => {
      warn("profiles.list")(error);
      setProfiles([]);
    });
    return () => {
      for (const stop of unsubscribe) stop();
    };
  }, []);

  const active = profiles?.find((profile) => profile.active) ?? null;
  const activeId = active?.id;
  useEffect(() => {
    if (activeId) detectEnv(); // Each profile has its own harness logins.
  }, [activeId]);

  /** Runs one attempt, and shows how it went unless the user has moved on. */
  const start = (
    kind: Attempt["kind"],
    profileId: ProfileId | null,
    run: (isCurrent: () => boolean) => Promise<ConnectFailure | null>,
  ) => {
    const turn = ++newest.current;
    const isCurrent = () => turn === newest.current;
    const end = (code: ConnectFailure["code"] | null) => {
      if (!isCurrent()) return;
      setAttempt(null);
      if (code === "notInstalled") detectEnv();
      if (code === null) setAsked(null);
      setFailure(code === "cancelled" ? null : code);
    };
    setFailure(null);
    setAttempt({ kind, profileId, code: null });
    run(isCurrent).then(
      (failed) => end(failed && failed.code),
      (error: unknown) => {
        warn(`profiles.${kind}`)(error);
        end("failed");
      },
    );
  };

  const adopt = () =>
    start("adopt", null, async () => {
      const result = await foreman.invoke("profiles:create", {
        github: "adopt",
      });
      return result.ok ? null : result.failure;
    });
  const signIn = async (id: ProfileId) => {
    const result = await foreman.invoke("profiles:connectGitHub", id);
    return result.ok ? null : result.failure;
  };
  const connectNew = () =>
    start("connect", null, async (isCurrent) => {
      const created = await foreman.invoke("profiles:create", {
        github: "connect",
      });
      if (!created.ok) return created.failure;
      const { profileId } = created.value;
      let failed: ConnectFailure | null = { code: "cancelled" };
      try {
        if (isCurrent()) {
          setAttempt({ kind: "connect", profileId, code: null });
          failed = await signIn(profileId);
        }
      } finally {
        // It never had a login, so there is nothing to keep.
        if (failed) await foreman.invoke("profiles:remove", profileId);
      }
      return failed;
    });
  const cancel = () => {
    newest.current++;
    if (attempt?.profileId)
      foreman
        .invoke("profiles:cancelConnect", attempt.profileId)
        .catch(warn("profiles.cancel"));
    setAttempt(null);
    setFailure(null);
  };

  const mustReconnect = isSignedOut(active) && asked !== "add";
  const step = (): ConnectPanelProps["step"] => {
    if (attempt?.kind === "connect")
      return { name: "waiting", code: attempt.code, onCancel: cancel };
    if (active && mustReconnect)
      return {
        name: "reconnect",
        login: active.login,
        onReconnect: () => start("connect", active.id, () => signIn(active.id)),
      };
    return {
      name: "choose",
      isAdopting: attempt?.kind === "adopt",
      onAdopt: adopt,
      onConnect: connectNew,
      onClose: active
        ? () => {
            cancel();
            setAsked(null);
          }
        : undefined,
    };
  };
  const isAsking =
    profiles !== null && (!active || mustReconnect || asked || attempt);

  return {
    profiles: profiles ?? [],
    active,
    setActive: (id) => {
      cancel();
      setAsked(null);
      foreman
        .invoke("profiles:setActive", id)
        .catch(warn("profiles.setActive"));
    },
    startConnect: () => {
      setFailure(null);
      setAsked(isSignedOut(active) ? "add" : "connect");
      // Also checks every login again, for a list that GitHub just refused.
      foreman.invoke("profiles:list").catch(warn("profiles.list"));
    },
    connect: isAsking
      ? { gh, step: step(), failure, onDetect: detectEnv, onCopy: copy }
      : null,
  };
}
