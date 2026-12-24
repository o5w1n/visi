import type { CharacterProfile, ChoreographyClip, Framing, Moment, TabId } from "../types.ts";
import { parseCharacter, parseClip, parseMoment } from "./schema.ts";

const LS_SESSION = "visi-studio-session-v1";
export const TAB_IDS: readonly TabId[] = ["character", "gaze", "feelings", "actions", "timeline", "export"];

/** Saves a value and says whether it was stored. When storage is full or blocked the studio still works, it just will not remember. */
export function save(name: string, value: unknown): boolean {
  try {
    localStorage.setItem(name, JSON.stringify(value));
    return true;
  } catch {
    return false;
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

function parseSession(raw: unknown): Session | null {
  if (raw === null || typeof raw !== "object") return null;
  const given = raw as Record<string, unknown>;
  if (typeof given.characterId !== "string") return null;
  return {
    characterId: given.characterId,
    unsaved: given.unsaved ? parseCharacter(given.unsaved) : null,
    tab: TAB_IDS.find((tab) => tab === given.tab) ?? "character",
    framing: given.framing === "face" ? "face" : "bust",
  };
}

export function loadSession(): Session | null {
  try {
    return parseSession(JSON.parse(localStorage.getItem(LS_SESSION) ?? "null"));
  } catch {
    return null;
  }
}

export const saveSession = (session: Session) => save(LS_SESSION, session);

// Kept for this tab only, so a reload carries on with the user's work while the same link in a new tab opens afresh.
const SS_TAB = "visi-studio-tab-v1";

/** What this tab has open. It holds the shared items themselves, because the address bar may get another link before they are saved. */
export type TabNote = {
  session: Session | null;
  /** Where the user was before they opened a link. */
  home: Session | null;
  /** Unsaved work from before the link that has not fitted in storage yet. */
  waiting: CharacterProfile | null;
  character: CharacterProfile | null;
  clip: ChoreographyClip | null;
  moment: Moment | null;
};

export function saveTabNote(note: TabNote) {
  try {
    sessionStorage.setItem(SS_TAB, JSON.stringify({ hash: window.location.hash, ...note }));
  } catch {
    // Storage is full or blocked. A reload opens the link again.
  }
}

/** The note for the link in the address bar, or null when this tab has not opened it before. */
export function loadTabNote(): TabNote | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(SS_TAB) ?? "null");
    if (raw === null || typeof raw !== "object") return null;
    const given = raw as Record<string, unknown>;
    if (given.hash !== window.location.hash) return null;
    return {
      session: parseSession(given.session),
      home: parseSession(given.home),
      waiting: parseCharacter(given.waiting),
      character: parseCharacter(given.character),
      clip: parseClip(given.clip),
      moment: parseMoment(given.moment),
    };
  } catch {
    return null;
  }
}
