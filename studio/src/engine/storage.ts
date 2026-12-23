import type { CharacterProfile, Framing, TabId } from "../types.ts";
import { parseCharacter } from "./schema.ts";

const LS_SESSION = "visi-studio-session-v1";
export const TAB_IDS: readonly TabId[] = ["character", "gaze", "feelings", "actions", "timeline", "export"];

export function save(name: string, value: unknown) {
  try {
    localStorage.setItem(name, JSON.stringify(value));
  } catch {
    // Storage is full or blocked. The studio still works, it just will not remember.
  }
}

/** Loads a saved list one item at a time, so a damaged entry does not take the others with it. */
export function loadList<T>(name: string, parse: (item: unknown) => T | null): T[] {
  try {
    const raw = localStorage.getItem(name);
    if (!raw) return [];
    const list: unknown = JSON.parse(raw);
    if (!Array.isArray(list)) return [];
    const good = list.map(parse).filter((item): item is NonNullable<typeof item> => item !== null);
    // The list is written back without the damaged entries, so keep the original to recover from.
    if (good.length < list.length) {
      try {
        localStorage.setItem(`${name}-damaged`, raw);
      } catch {
        // No room for the copy. The good entries still have to be returned, or the empty list would be saved over them.
      }
    }
    return good;
  } catch {
    return [];
  }
}

export type Session = {
  characterId: string;
  /** The avatar with its unsaved changes, or null when there are none. */
  unsaved: CharacterProfile | null;
  tab: TabId;
  framing: Framing;
};

export function loadSession(): Session | null {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(LS_SESSION) ?? "null");
    if (raw === null || typeof raw !== "object") return null;
    const given = raw as Record<string, unknown>;
    if (typeof given.characterId !== "string") return null;
    return {
      characterId: given.characterId,
      unsaved: given.unsaved ? parseCharacter(given.unsaved) : null,
      tab: TAB_IDS.find((tab) => tab === given.tab) ?? "character",
      framing: given.framing === "face" ? "face" : "bust",
    };
  } catch {
    return null;
  }
}

export const saveSession = (session: Session) => save(LS_SESSION, session);

// Kept for this tab only, so a reload carries on with the user's work while the same link in a new tab opens afresh.
const SS_LINK = "visi-studio-open-link";

/** Notes that the link in the address bar has been opened in this tab. */
export function markLinkOpened() {
  try {
    sessionStorage.setItem(SS_LINK, window.location.hash);
  } catch {
    // Storage is blocked. A reload opens the link again.
  }
}

export function linkWasOpened(): boolean {
  try {
    return sessionStorage.getItem(SS_LINK) === window.location.hash;
  } catch {
    return false;
  }
}
