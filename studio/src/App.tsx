import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HelpCircle, RotateCcw, Save } from "lucide-react";
import {
  createVisi,
  useVisi,
  type AccentName,
  type AccentSettings,
  type Activity,
  type FeelingName,
  type Form,
  type Pad,
  type Preset,
  type Vec,
  type VisiState,
  type VisiStore,
} from "visi-react";
import { nearestFeeling } from "@visi-core/pad.ts";
import { allowed, figureName, FIGURES, randomPair } from "@visi-core/parts/figure.ts";
import { LISTENING_ACCENTS } from "@visi-core/accents.ts";
import { WORK_WAIT } from "@visi-core/data.ts";
import {
  BODIES,
  BUILT_IN_CHARACTERS,
  BUILT_IN_CLIPS,
  BUILT_IN_PRESETS,
  FEELING_NAMES,
  HEADS,
  PAD_POINTS,
} from "./data/catalog.ts";
import {
  SHARED_ID,
  type CharacterProfile,
  type ChoreographyClip,
  type ClipKeyframe,
  type Framing,
  type NamedPreset,
  type PhotoSettings,
  type TabId,
  type TrackKind,
} from "./types.ts";
import { isTyping } from "./engine/keyboard.ts";
import { newId, parseCharacter, parseClip, parseNamedPreset } from "./engine/schema.ts";
import { loadList, loadSession, loadTabNote, save, saveSession, saveTabNote, TAB_IDS, type Session, type TabNote } from "./engine/storage.ts";
import { buildShareUrl, clearShareHash, copyToClipboard, hasShareHash, readShareFromHash } from "./engine/urlHash.ts";
import { Stage } from "./components/Stage.tsx";
import { Toast, type ToastMessage } from "./components/Toast.tsx";
import { TransportBar } from "./components/TransportBar.tsx";
import { PhotoMode } from "./components/PhotoMode.tsx";
import { DocsModal, HelpModal, ShortcutsModal } from "./components/Modals.tsx";
import { CharacterTab } from "./components/tabs/CharacterTab.tsx";
import { GazeTab } from "./components/tabs/GazeTab.tsx";
import { FeelingsTab } from "./components/tabs/FeelingsTab.tsx";
import { ActionsTab, type VoiceMode } from "./components/tabs/ActionsTab.tsx";
import { TimelineTab } from "./components/tabs/TimelineTab.tsx";
import { ExportTab } from "./components/tabs/ExportTab.tsx";

const LS_CHARS = "visi-studio-custom-chars-v1";
const LS_PRESETS = "visi-studio-custom-presets-v1";
const LS_CLIPS = "visi-studio-custom-clips-v1";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const EDITABLE = ["name", "head", "body", "spikiness", "restingMood", "colours", "params"] as const;

/** Whether an avatar has been changed since it was picked. */
const differs = (a: CharacterProfile, b: CharacterProfile) =>
  EDITABLE.some((part) => JSON.stringify(a[part]) !== JSON.stringify(b[part]));

/** A point as the name of the feeling that sits exactly on it, or the point itself. */
function moodAt(pad: Pad): FeelingName | Pad {
  const name = nearestFeeling(pad);
  const at = PAD_POINTS[name];
  return at.pleasure === pad.pleasure && at.arousal === pad.arousal && at.dominance === pad.dominance ? name : pad;
}

/** The tracks that hold a value until their next keyframe. Activity and form are not here, because each can change the other. */
const HELD_TRACKS: readonly TrackKind[] = ["feeling", "spikiness", "gaze"];

/** Unsaved work from before a link was opened, as an avatar of its own. The id comes from its content, so it is only added once. */
function recovered(unsaved: CharacterProfile): CharacterProfile {
  let sum = 0;
  for (const char of JSON.stringify(unsaved)) sum = (sum * 31 + char.charCodeAt(0)) | 0;
  return { ...unsaved, id: `unsaved-${(sum >>> 0).toString(36)}`, name: `${unsaved.name} (unsaved)`, builtIn: false };
}

/** Brings a feeling back. A held one goes on for the time it had left. */
function feelAgain(visi: VisiStore, feeling: VisiState["feeling"]) {
  const left = feeling?.until ? (feeling.until - Date.now()) / 1000 : undefined;
  if (feeling && (left === undefined || left > 0)) visi.feel(feeling, { hold: left });
  else visi.feel(null);
}

const TAB_TITLES: Record<TabId, string> = {
  character: "Avatars",
  gaze: "Gaze & Pose",
  feelings: "Feelings",
  actions: "Actions & States",
  timeline: "Clips",
  export: "Export",
};

export function App() {
  const share = useMemo(() => readShareFromHash(), []);
  // After a reload the session goes on where it was, with what the link brought still in the lists.
  const opened = useMemo(() => loadTabNote(), []);
  const initialShare = opened ? null : share;
  const { character: sharedCharacter, clip: sharedClip } = opened ?? share ?? {};
  const storedSession = useMemo(() => loadSession(), []);
  // The stored session is not touched while a link is only being looked at, so the tab has its own.
  const ownSession = (share || opened?.waiting) && opened?.session;
  const initialSession = initialShare ? null : ownSession || storedSession;
  const [waiting, setWaiting] = useState<CharacterProfile | null>(() =>
    initialShare ? storedSession && storedSession.unsaved && recovered(storedSession.unsaved) : (opened?.waiting ?? null),
  );
  const moment = share && opened?.moment;

  // Collections. Something from a share link is marked built-in, so changing it makes a copy that is saved.
  const [customCharacters, setCustomCharacters] = useState<CharacterProfile[]>(() => {
    const stored = loadList(LS_CHARS, parseCharacter);
    if (waiting && !stored.some((c) => c.id === waiting.id)) stored.push(waiting);
    return sharedCharacter ? [{ ...sharedCharacter, id: SHARED_ID, builtIn: true }, ...stored] : stored;
  });

  const [customPresets, setCustomPresets] = useState<NamedPreset[]>(() => loadList(LS_PRESETS, parseNamedPreset));

  const [customClips, setCustomClips] = useState<ChoreographyClip[]>(() => {
    const stored = loadList(LS_CLIPS, parseClip);
    return sharedClip ? [{ ...sharedClip, id: SHARED_ID, builtIn: true }, ...stored] : stored;
  });

  const characters = useMemo(() => [...BUILT_IN_CHARACTERS, ...customCharacters], [customCharacters]);
  const presets = useMemo(() => [...BUILT_IN_PRESETS, ...customPresets], [customPresets]);
  const clips = useMemo(() => [...BUILT_IN_CLIPS, ...customClips], [customClips]);

  // Active character (editable draft overlay on active selection)
  const [activeCharId, setActiveCharId] = useState<string>(() => {
    if (initialShare) return SHARED_ID;
    const last = initialSession?.characterId;
    return last && (last !== SHARED_ID || sharedCharacter) ? last : "builtin-visitor";
  });
  const activeCharacterBase = characters.find((c) => c.id === activeCharId) ?? BUILT_IN_CHARACTERS[1];
  const [draftOverrides, setDraftOverrides] = useState<Partial<CharacterProfile>>(() => {
    if (!initialSession?.unsaved) return {};
    const { name, figure, head, body, spikiness, restingMood, colours, params } = initialSession.unsaved;
    return { name, figure, head, body, spikiness, restingMood, colours, params };
  });
  /** A look from Surprise me, a preset or a state. It is only on stage, and becomes an edit once the user keeps it or builds on it. */
  const [preview, setPreview] = useState<Partial<CharacterProfile> | null>(null);
  const draftCharacter: CharacterProfile = useMemo(
    () => ({ ...activeCharacterBase, ...draftOverrides }),
    [activeCharacterBase, draftOverrides],
  );
  const activeCharacter: CharacterProfile = useMemo(() => ({ ...draftCharacter, ...preview }), [draftCharacter, preview]);
  const unsaved = useMemo(() => differs(draftCharacter, activeCharacterBase), [draftCharacter, activeCharacterBase]);
  const previewing = useMemo(() => differs(activeCharacter, draftCharacter), [activeCharacter, draftCharacter]);
  const isShared = activeCharacterBase.id === SHARED_ID;

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState<TabId>(initialSession?.tab ?? "character");
  const drawerScrollRef = useRef<HTMLDivElement | null>(null);
  const [photoMode, setPhotoMode] = useState(false);
  const [editingCharacter, setEditingCharacter] = useState(false);
  const [footerSlot, setFooterSlot] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (drawerScrollRef.current) drawerScrollRef.current.scrollTop = 0;
  }, [activeTab]);
  const [showHelp, setShowHelp] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastId = useRef(0);

  const showToast = useCallback((text: string, undo?: () => void, replacesDraft = false) => {
    setToast({ id: ++toastId.current, text, undo, replacesDraft });
  }, []);
  const clearToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!hasShareHash() || share) return;
    showToast("That share link is damaged and could not be opened.");
    clearShareHash();
  }, [share, showToast]);

  // A link pasted into an open studio changes only the hash, which does not load the page.
  useEffect(() => {
    const onHashChange = () => {
      if (hasShareHash()) window.location.reload();
    };
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  // Once everything the link brought has been saved, the address bar no longer needs it.
  const avatarLeft = customCharacters.find((c) => c.id === SHARED_ID) ?? null;
  const clipLeft = customClips.find((c) => c.id === SHARED_ID) ?? null;
  useEffect(() => {
    if (share && !avatarLeft && !clipLeft) clearShareHash();
  }, [share, avatarLeft, clipLeft]);

  // Persist custom items
  useEffect(() => {
    const stored = save(LS_CHARS, customCharacters.filter((c) => c.id !== SHARED_ID));
    if (!waiting) return;
    if (stored) setWaiting(null);
    const text = stored
      ? `Your unsaved changes are in your avatars as "${waiting.name}"`
      : `Browser storage is full, so "${waiting.name}" is only kept in this tab. Delete something to make room.`;
    // An Undo on offer is worth more than this note.
    setToast((shown) => (shown?.undo ? shown : { id: ++toastId.current, text }));
  }, [customCharacters, waiting]);
  useEffect(() => void save(LS_PRESETS, customPresets), [customPresets]);
  useEffect(() => void save(LS_CLIPS, customClips.filter((c) => c.id !== SHARED_ID)), [customClips]);

  // View & store options
  const [framing, setFraming] = useState<Framing>(initialShare?.framing ?? initialSession?.framing ?? "bust");
  // `<Visi>` shows stills to people who ask for less motion. The studio starts that way too, and Play turns it back on.
  const [still, setStill] = useState(() => window.matchMedia(REDUCED_MOTION).matches);

  const [followPointer, setFollowPointer] = useState(true);
  const [ballWhileWorking, setBallWhileWorking] = useState(true);
  const [gaze, setGaze] = useState<Vec | null>(initialShare?.gaze ?? moment?.gaze ?? null);
  const [showDomTargets, setShowDomTargets] = useState(false);
  const [activeDomTarget, setActiveDomTarget] = useState<string | null>(null);

  // Feeling transition defaults
  const [overSec, setOverSec] = useState(0.7);
  const [holdEnabled, setHoldEnabled] = useState(false);
  const [holdSec, setHoldSec] = useState(3.0);
  const [settleMotion, setSettleMotion] = useState(false);

  // Photo Mode settings
  const [photoSettings, setPhotoSettings] = useState<PhotoSettings>({
    framing: "bust",
    offsetX: 0,
    offsetY: 0,
    zoom: 100,
    radius: 16,
    bgStyle: "radial",
    bgColor1: "#182235",
    bgColor2: "#090d14",
    bgAngle: 135,
    resolution: 1024,
    format: "png",
  });

  // Live VisiStore — recreated only when immutable createVisi options (colours, followPointer, ballWhileWorking) change
  const coloursKey = JSON.stringify(activeCharacter.colours ?? null);
  const lastStateRef = useRef<VisiState | null>(null);
  const stageCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [visi, setVisi] = useState<VisiStore>(() => {
    const store = createVisi({
      head: activeCharacter.head,
      body: activeCharacter.body,
      restingMood: activeCharacter.restingMood,
      spikiness: activeCharacter.spikiness,
      followPointer,
      ballWhileWorking,
      colours: activeCharacter.colours,
    });
    if (initialShare?.feeling) store.feel(initialShare.feeling);
    if (moment?.feeling) feelAgain(store, moment.feeling);
    const activity = initialShare?.activity ?? moment?.activity;
    if (activity) {
      const m: Record<Activity, () => void> = {
        idle: store.idle,
        listening: store.listen,
        thinking: store.think,
        speaking: store.speak,
        working: store.work,
      };
      m[activity]();
    }
    const form = initialShare?.form ?? moment?.form;
    if (form) store.form(form);
    return store;
  });

  const liveState = useVisi(visi);
  const visiRef = useRef(visi);
  visiRef.current = visi;

  /** A ball looks the same for every avatar, so a new one is shown as a figure unless work is what made the ball. */
  const showFigure = () => {
    const { form, activity } = visiRef.current.state;
    if (form === "ball" && activity !== "working") visiRef.current.form("figure");
  };

  const showCharacter = (profile: CharacterProfile) => {
    showFigure();
    // A preset can change the eyes and the expressiveness. An avatar has its own.
    visiRef.current.character({ head: profile.head, body: profile.body, eyes: {} });
    visiRef.current.setExpressiveness(1);
    visiRef.current.setSpikiness(profile.spikiness);
    visiRef.current.setRestingMood(profile.restingMood);
  };

  /** The way back to the avatar on stage now, with its unsaved changes and what it feels. */
  const rememberCharacter = () => {
    const [id, draft, shown, profile] = [activeCharId, draftOverrides, preview, activeCharacter];
    const { feeling } = visiRef.current.state;
    return () => {
      setActiveCharId(id);
      setDraftOverrides(draft);
      setPreview(shown);
      showCharacter(profile);
      feelAgain(visiRef.current, feeling);
    };
  };
  const dropChanges = () => {
    setDraftOverrides({});
    setPreview(null);
  };
  /** Lets go of a feeling left from before, so the avatar is seen in its own resting mood. A clip that is playing keeps its own. */
  const showResting = () => {
    if (!clipPlaying) visiRef.current.feel(null);
  };
  const editCount = useRef(0);
  /** Called on every edit to the avatar. An Undo that would write over the edit is taken away. */
  const noteEdit = () => {
    editCount.current++;
    setToast((shown) => (shown?.replacesDraft ? null : shown));
  };
  lastStateRef.current = liveState;

  // Throttle recreating VisiStore when colours / followPointer / ballWhileWorking change
  const initialMountRef = useRef(true);
  useEffect(() => {
    if (initialMountRef.current) {
      initialMountRef.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const prev = lastStateRef.current;
      const nextStore = createVisi({
        head: prev?.head ?? activeCharacter.head,
        body: prev?.body ?? activeCharacter.body,
        restingMood: prev?.restingMood ?? activeCharacter.restingMood,
        spikiness: prev?.spikiness ?? activeCharacter.spikiness,
        followPointer,
        ballWhileWorking,
        colours: activeCharacter.colours,
      });
      if (prev) {
        nextStore.load(prev);
      }
      setVisi(nextStore);
    }, 80);
    return () => clearTimeout(timer);
  }, [coloursKey, followPointer, ballWhileWorking]);

  // Keep live countdown for held feelings
  const [holdRemainingSec, setHoldRemainingSec] = useState<number | null>(null);
  useEffect(() => {
    const until = liveState.feeling?.until ?? null;
    if (!until) {
      setHoldRemainingSec(null);
      return;
    }
    const tick = () => {
      const rem = (until - Date.now()) / 1000;
      setHoldRemainingSec(rem > 0 ? rem : null);
    };
    tick();
    const id = setInterval(tick, 100);
    return () => clearInterval(id);
  }, [liveState.feeling?.until]);

  // Voice driver (auto / manual / synth / live mic)
  const [voiceMode, setVoiceMode] = useState<VoiceMode>("auto");
  const [voiceLevel, setVoiceLevel] = useState(0.5);
  // The synth and the microphone set this on every frame. As React state it would restart their own effect each time.
  const voiceNow = useRef(0);

  // A change of activity hands the voice back to the figure, so the level is given again after one.
  useEffect(() => {
    if (voiceMode !== "manual") return;
    voiceNow.current = voiceLevel;
    visi.voice(voiceLevel);
  }, [voiceMode, voiceLevel, visi, liveState.activity]);

  useEffect(() => {
    if (voiceMode === "manual") return () => visi.voice(null);
    if (voiceMode === "auto") return;

    let raf = 0;
    let stopped = false;
    let stream: MediaStream | null = null;
    let audioCtx: AudioContext | null = null;
    const follow = (levelAt: (now: number) => number) => {
      const step = (now: number) => {
        voiceNow.current = Math.min(1, Math.max(0, levelAt(now)));
        visi.voice(voiceNow.current);
        raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };

    if (voiceMode === "synth") {
      const start = performance.now();
      follow((now) => {
        const t = (now - start) / 1000;
        // Organic syllable-like loudness envelope
        const phrase = Math.sin(t * 2.1) > -0.35 ? 1 : 0.15;
        const syllable = 0.5 + 0.5 * Math.sin(t * 14.5 + Math.sin(t * 4.3));
        return phrase * (0.2 + 0.78 * syllable);
      });
    } else {
      const listen = async () => {
        // Browsers leave mediaDevices out on pages that are not served securely.
        if (!navigator.mediaDevices) throw new Error("no microphone access");
        const opened = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (stopped) {
          opened.getTracks().forEach((track) => track.stop());
          return;
        }
        stream = opened;
        audioCtx = new AudioContext();
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        audioCtx.createMediaStreamSource(opened).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        follow(() => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const sample of data) sum += ((sample - 128) / 128) ** 2;
          return Math.sqrt(sum / data.length) * 5.5;
        });
      };
      listen().catch(() => {
        if (stopped) return;
        showToast("The microphone is not available. Check the browser's permission for this page.");
        setVoiceMode("auto");
      });
    }

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((track) => track.stop());
      audioCtx?.close().catch(() => {});
      voiceNow.current = 0;
      visi.voice(null);
    };
  }, [voiceMode, visi, showToast]);

  // Choreography Timeline playback engine
  const [activeClipId, setActiveClipId] = useState<string>(() =>
    initialShare?.clip ? SHARED_ID : (moment?.clipId ?? BUILT_IN_CLIPS[0].id),
  );
  const activeClip = clips.find((c) => c.id === activeClipId) ?? BUILT_IN_CLIPS[0];

  // Keep the session, and what this tab would need to carry on after a reload.
  const home = useRef<Session | null>(opened ? opened.home : storedSession && { ...storedSession, unsaved: null });
  const tabNote = useRef<TabNote | null>(null);
  useEffect(() => {
    const now: Session = { characterId: activeCharId, unsaved: unsaved ? draftCharacter : null, tab: activeTab, framing };
    if (activeCharId !== SHARED_ID) home.current = now;
    const { feeling, activity, form } = liveState;
    tabNote.current = {
      session: now,
      home: home.current,
      waiting,
      character: avatarLeft,
      clip: clipLeft,
      moment: { feeling, activity, form, gaze, clipId: activeClipId },
    };
    saveTabNote(tabNote.current);

    // The stored session still holds the only lasting copy of work that is waiting for room.
    if (waiting) return;
    if (activeCharId !== SHARED_ID || unsaved) saveSession(now);
    // Only looking at a link leaves the stored session alone, unless it still has edits to the shared avatar that are gone now.
    else if (loadSession()?.characterId === SHARED_ID) saveSession(home.current ?? now);
  }, [activeCharId, unsaved, draftCharacter, activeTab, framing, waiting, avatarLeft, clipLeft, liveState, gaze, activeClipId]);
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipLoop, setClipLoop] = useState(true);
  const [clipSpeed, setClipSpeed] = useState(1);
  const [clipTime, setClipTimeShown] = useState(0);
  // The playback loop reads and writes this one, so a seek while playing moves the clip.
  const clipTimeRef = useRef(0);
  const setClipTime = useCallback((time: number) => {
    clipTimeRef.current = time;
    setClipTimeShown(time);
  }, []);
  const ownSpikiness = useRef(activeCharacter.spikiness);
  ownSpikiness.current = activeCharacter.spikiness;
  const firedRef = useRef<Set<string>>(new Set());

  const applyActivity = useCallback(
    (act: Activity) => {
      const map: Record<Activity, () => void> = {
        idle: visi.idle,
        listening: visi.listen,
        thinking: visi.think,
        speaking: visi.speak,
        working: visi.work,
      };
      map[act]();
    },
    [visi],
  );

  const fireKeyframe = useCallback(
    (kf: ClipKeyframe) => {
      switch (kf.track) {
        case "feeling":
          visi.feel(kf.feeling ?? null, kf.feelingOver ? { over: kf.feelingOver } : undefined);
          break;
        case "activity":
          if (kf.activity) applyActivity(kf.activity);
          break;
        case "accent":
          if (kf.accent) {
            if (visi.state.activity !== "speaking" && !(visi.state.activity === "listening" && LISTENING_ACCENTS.includes(kf.accent))) {
              visi.speak();
            }
            if (visi.state.form !== "figure") visi.form("figure");
            visi.accent(kf.accent, kf.accentSettings);
          }
          break;
        case "form":
          if (kf.form) visi.form(kf.form);
          break;
        case "spikiness":
          // Only on stage. The avatar being edited keeps its own.
          if (kf.spikiness !== undefined) visi.setSpikiness(kf.spikiness);
          break;
        case "gaze":
          setActiveDomTarget(null);
          setGaze(kf.gaze ?? null);
          break;
      }
    },
    [visi, applyActivity],
  );

  /** Puts the stage where the clip has it at `time`. A track with no keyframe yet goes back to how the avatar rests. */
  const showClipAt = useCallback(
    (time: number) => {
      const sorted = [...activeClip.keyframes].sort((a, b) => a.time - b.time);
      const past = sorted.filter((kf) => kf.time <= time + 0.005);
      firedRef.current = new Set(past.map((kf) => kf.id));
      const uses = (track: TrackKind) => sorted.some((kf) => kf.track === track);

      // Starting work books the ball and leaving it brings the figure back, so these two are replayed in order.
      if (uses("activity")) visi.idle();
      if (uses("form") && visi.state.activity !== "working") visi.form("figure");
      const moves = past.filter((kf) => kf.track === "activity" || kf.track === "form");
      moves.forEach(fireKeyframe);
      const lastMove = moves.at(-1);
      if (lastMove?.activity === "working" && ballWhileWorking && time - lastMove.time >= WORK_WAIT) visi.form("ball");

      for (const track of HELD_TRACKS) {
        if (!uses(track)) continue;
        const kf = past.findLast((k) => k.track === track);
        if (kf) fireKeyframe(kf);
        else if (track === "feeling") visi.feel(null);
        else if (track === "spikiness") visi.setSpikiness(ownSpikiness.current);
        else setGaze(null);
      }
      for (const kf of past) if (kf.track === "accent" && time - kf.time < 0.08) fireKeyframe(kf);
      // Replaying the activity hands the voice back to the figure, even when it ends on the same one.
      if (voiceMode === "manual") visi.voice(voiceNow.current);
    },
    [activeClip, fireKeyframe, visi, ballWhileWorking, voiceMode],
  );

  const seekClip = useCallback(
    (targetTime: number) => {
      const time = Math.max(0, Math.min(activeClip.duration, targetTime));
      setClipTime(time);
      showClipAt(time);
    },
    [activeClip.duration, setClipTime, showClipAt],
  );

  const playClip = () => {
    const at = clipTimeRef.current;
    if (at < 0.01 || at >= activeClip.duration - 0.05) seekClip(0);
    setStill(false);
    setClipPlaying(true);
  };

  /** Stops and rewinds, and gives the avatar back the spikes the clip may have changed. */
  const rewindClip = () => {
    setClipPlaying(false);
    setClipTime(0);
    firedRef.current.clear();
    visiRef.current.setSpikiness(ownSpikiness.current);
  };

  useEffect(() => {
    if (!clipPlaying) return;
    let raf = 0;
    let last = performance.now();
    const sorted = [...activeClip.keyframes].sort((a, b) => a.time - b.time);

    const step = (now: number) => {
      const t = clipTimeRef.current + Math.min(Math.max(0, now - last) / 1000, 0.1) * clipSpeed;
      last = now;
      if (t >= activeClip.duration) {
        if (!clipLoop) {
          setClipTime(activeClip.duration);
          setClipPlaying(false);
          visi.setSpikiness(ownSpikiness.current);
          return;
        }
        seekClip(0);
      } else {
        for (const kf of sorted) {
          if (kf.time <= t && !firedRef.current.has(kf.id)) {
            firedRef.current.add(kf.id);
            fireKeyframe(kf);
          }
        }
        setClipTime(t);
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [clipPlaying, clipSpeed, clipLoop, activeClip, fireKeyframe, seekClip, setClipTime, visi]);

  // Derived active feeling info
  const currentPad: Pad = liveState.feeling ?? liveState.restingMood;
  const activeFeelingName = nearestFeeling(currentPad);
  const isAtRestingMood = liveState.feeling === null;
  const feelingLabel = isAtRestingMood ? `resting (${activeFeelingName})` : activeFeelingName;

  // Handlers
  const handleSelectCharacter = (id: string) => {
    const picked = characters.find((c) => c.id === id);
    if (!picked || id === activeCharId) return;
    const undo = rememberCharacter();
    setActiveCharId(id);
    dropChanges();
    showCharacter(picked);
    showResting();
    if (unsaved) showToast(`Left "${draftCharacter.name}" without saving`, undo, true);
  };

  const handleRevert = () => {
    const undo = rememberCharacter();
    dropChanges();
    showCharacter(activeCharacterBase);
    showToast(`Reverted "${activeCharacterBase.name}"`, undo, true);
  };

  const handleKeepPreview = () => {
    noteEdit();
    setDraftOverrides((prev) => ({ ...prev, ...preview }));
    setPreview(null);
  };

  /** Ends a preview: the look, and the feeling and activity that came with it. */
  const handleLeavePreview = () => {
    noteEdit();
    setPreview(null);
    visi.idle();
    showCharacter(draftCharacter);
    showResting();
  };

  const handleUpdateActiveCharacter = (patch: Partial<CharacterProfile>) => {
    noteEdit();
    // An edit is made to what is on stage, so a look being previewed is kept with it.
    setDraftOverrides((prev) => ({ ...prev, ...preview, ...patch }));
    setPreview(null);
    if (patch.head || patch.body) {
      visi.character({
        head: patch.head ?? activeCharacter.head,
        body: patch.body ?? activeCharacter.body,
      });
    }
    if (patch.spikiness !== undefined) visi.setSpikiness(patch.spikiness);
    if (patch.restingMood !== undefined) visi.setRestingMood(patch.restingMood);
  };

  const handleSaveCharacter = (profile: CharacterProfile, asNew = false) => {
    const undo = rememberCharacter();
    const copies = asNew || Boolean(profile.builtIn);
    const name = profile.name.trim() || "Custom Visi";
    const clean: CharacterProfile = {
      ...profile,
      builtIn: false,
      id: copies ? newId("custom") : profile.id,
      name: BUILT_IN_CHARACTERS.some((c) => c.name === name) ? `${name} (custom)` : name,
    };
    setCustomCharacters((prev) => {
      if (!copies) return prev.map((c) => (c.id === clean.id ? clean : c));
      // Once saved, the avatar from the link has a permanent copy in its place.
      return [...prev.filter((c) => asNew || c.id !== profile.id), clean];
    });
    setActiveCharId(clean.id);
    dropChanges();
    showCharacter(clean);
    showToast(
      `Saved "${clean.name}"`,
      asNew && (unsaved || previewing)
        ? () => {
            setCustomCharacters((prev) => prev.filter((c) => c.id !== clean.id));
            undo();
          }
        : undefined,
      true,
    );
  };

  const handleDeleteCharacter = (id: string) => {
    const at = customCharacters.findIndex((c) => c.id === id);
    if (at < 0) return;
    const removed = customCharacters[at];
    const undo = rememberCharacter();
    setCustomCharacters((prev) => prev.filter((c) => c.id !== id));
    if (activeCharId === id) {
      setActiveCharId(BUILT_IN_CHARACTERS[1].id);
      dropChanges();
      showCharacter(BUILT_IN_CHARACTERS[1]);
      showResting();
    }
    const editsBefore = editCount.current;
    showToast(`Deleted "${removed.name}"`, () => {
      setCustomCharacters((prev) => prev.toSpliced(at, 0, removed));
      // It comes back to the list either way. It only goes on stage if nothing has been edited since.
      if (editCount.current === editsBefore) undo();
    });
  };

  /** Loads a preset or a state. A custom head fits bodies its designed head does not, and an avatar here cannot hold that pair. */
  const loadOnStage = (given: Preset | VisiState) => {
    const named = "figure" in given && given.figure ? FIGURES[given.figure] : undefined;
    const head = given.head ?? named?.head ?? visi.state.head;
    const body = given.body ?? named?.body ?? visi.state.body;
    const design = typeof head === "object" ? head.from : head;
    // The library names the problem itself when the head is a designed one or the names are wrong.
    const custom = typeof head === "object" || ("headShape" in given && given.headShape);
    if (custom && design in HEADS && body in BODIES && !allowed(design, body)) {
      throw new Error("The studio cannot show that custom head on that body yet.");
    }
    visi.load(given);
    adoptFromStore(given);
  };

  /** Previews what the store now shows, after a preset or a state has been loaded. */
  const adoptFromStore = (given: { spikiness?: number; restingMood?: unknown }) => {
    noteEdit();
    const { head, body, spikiness, restingMood } = visi.state;
    setPreview((prev) => ({
      ...prev,
      head,
      body,
      figure: figureName({ head, body }) ?? undefined,
      ...(given.spikiness !== undefined && { spikiness }),
      ...(given.restingMood !== undefined && { restingMood: moodAt(restingMood) }),
    }));
  };

  const handleFeelNamed = (name: FeelingName) => {
    visi.feel(name, {
      over: overSec,
      hold: holdEnabled ? holdSec : undefined,
      settleMotion,
    });
  };

  const handleFeelPad = (pad: Pad) => {
    visi.feel(pad, {
      over: overSec,
      hold: holdEnabled ? holdSec : undefined,
      settleMotion,
    });
  };

  const handleTriggerAccent = (kind?: AccentName, settings?: AccentSettings, autoSwitch = true) => {
    if (autoSwitch) {
      if (visi.state.form !== "figure") visi.form("figure");
      const canInCurrent =
        visi.state.activity === "speaking" ||
        (visi.state.activity === "listening" && kind !== undefined && LISTENING_ACCENTS.includes(kind));
      if (!canInCurrent) {
        if (kind && LISTENING_ACCENTS.includes(kind)) visi.listen();
        else visi.speak();
      }
    }
    visi.accent(kind, settings);
  };

  const handleRandomize = () => {
    const undo = rememberCharacter();
    const pair = randomPair({ head: activeCharacter.head, body: activeCharacter.body });
    const fig = figureName(pair);
    const randomFeeling = FEELING_NAMES[Math.floor(Math.random() * FEELING_NAMES.length)];
    const randomSpike = Number((Math.random() * 0.85).toFixed(2));
    noteEdit();
    setPreview((prev) => ({ ...prev, ...pair, figure: fig ?? undefined, spikiness: randomSpike }));
    visi.character(pair);
    visi.setSpikiness(randomSpike);
    showFigure();
    visi.feel(randomFeeling, { over: 0.45 });
    showToast(`${fig ? fig : `${pair.head} + ${pair.body}`} · ${randomFeeling}`, undo, true);
  };

  const handleCopyShareUrl = async () => {
    const { id: _id, builtIn: _builtIn, ...charData } = activeCharacter;
    const url = buildShareUrl({
      v: 1,
      character: charData,
      feeling: isAtRestingMood ? null : currentPad,
      activity: liveState.activity,
      form: liveState.form,
      framing,
      gaze,
      clip: !activeClip.builtIn || activeClip.id === SHARED_ID ? activeClip : undefined,
    });
    if (await copyToClipboard(url)) {
      showToast("Link copied");
      return;
    }
    // The address bar is the fallback only. Left there after a copy, a reload would bring this moment back over newer work.
    try {
      window.history.replaceState(null, "", url);
      if (tabNote.current) saveTabNote(tabNote.current);
      showToast("Could not reach the clipboard. The link is in the address bar.");
    } catch {
      showToast("Could not copy the link.");
    }
  };

  const openPhotoMode = () => {
    setPhotoSettings((prev) => ({ ...prev, framing }));
    setPhotoMode(true);
  };

  const togglePlayOrStill = () => {
    if (clipPlaying) setClipPlaying(false);
    else if (activeTab === "timeline") playClip();
    else setStill((now) => !now);
  };

  // Shortcuts that work on every tab. The Clips tab adds its own, and handles Space there.
  useEffect(() => {
    if (photoMode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTyping(e) || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      const tab = TAB_IDS[Number(e.key) - 1];
      if (tab) setActiveTab(tab);
      else if (e.key === "?") setShowShortcuts(true);
      else if (e.key.toLowerCase() === "r") handleRandomize();
      else if (e.key.toLowerCase() === "p") openPhotoMode();
      else if (e.code === "Space" && activeTab !== "timeline" && !(e.target as HTMLElement).closest("button, a, input[type=color]")) {
        e.preventDefault();
        togglePlayOrStill();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // Mobile vertical split resize handle
  const [mobileStageVh, setMobileStageVh] = useState(42);
  const onResizerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const onMove = (ev: PointerEvent) => {
      const pct = Math.max(24, Math.min(68, (ev.clientY / window.innerHeight) * 100));
      setMobileStageVh(pct);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  };

  if (photoMode) {
    return (
      <>
        <PhotoMode
          visi={visi}
          character={activeCharacter}
          currentPad={currentPad}
          activeFeelingName={activeFeelingName}
          activity={liveState.activity}
          form={liveState.form}
          spikiness={liveState.spikiness}
          gaze={gaze}
          still={still}
          settings={photoSettings}
          onSettingsChange={(patch) => setPhotoSettings((prev) => ({ ...prev, ...patch }))}
          onGazeChange={setGaze}
          onFeelNamed={handleFeelNamed}
          onFormChange={(f) => visi.form(f)}
          onSpikinessChange={(s) => handleUpdateActiveCharacter({ spikiness: s })}
          onStillChange={setStill}
          onExit={() => setPhotoMode(false)}
          onToast={showToast}
        />
        <Toast message={toast} onDone={clearToast} />
      </>
    );
  }

  return (
    <div className="studio-shell" style={{ ["--mobile-stage-h" as string]: `${mobileStageVh}vh` }}>
      {/* Left Dark WebGL Stage */}
      <Stage
        visi={visi}
        activeTab={activeTab}
        framing={framing}
        still={still}
        activity={liveState.activity}
        feelingLabel={feelingLabel}
        form={liveState.form}
        params={activeCharacter.params}
        gaze={gaze}
        activeDomTarget={activeDomTarget}
        showDomTargets={showDomTargets}
        isSequencePlaying={clipPlaying}
        sequenceName={activeClip.name}
        canvasRefOut={stageCanvasRef}
        onGazeChange={setGaze}
        onSelectDomTarget={setActiveDomTarget}
        onOpenPhotoMode={openPhotoMode}
        onOpenDocs={() => setShowDocs(true)}
        onRandomizeCharacter={handleRandomize}
      />

      {/* Mobile Vertical Split Resizer */}
      <div
        className="mobile-resizer"
        role="separator"
        aria-orientation="horizontal"
        aria-label="Resize preview and editor"
        onPointerDown={onResizerDown}
      />

      {/* Right Light Studio Drawer */}
      <main className="drawer-pane">
        <div className="drawer-scroll" ref={drawerScrollRef}>
          <div className="drawer-header">
            <div>
              <div className="drawer-eyebrow">{activeCharacter.name}</div>
              <div className="drawer-title-row">
                <h1 className="drawer-title">{TAB_TITLES[activeTab]}</h1>
                <button
                  id="studio-help-btn"
                  type="button"
                  className="help-icon-btn"
                  title="What is this?"
                  aria-label="What is this?"
                  onClick={() => setShowHelp(true)}
                >
                  <HelpCircle size={14} />
                </button>
              </div>
            </div>
            {previewing ? (
              <div className="unsaved-bar">
                <span>Previewing a look</span>
                <button type="button" className="btn btn-sm" onClick={handleLeavePreview}>
                  <RotateCcw size={12} />
                  Back to {draftCharacter.name}
                </button>
                <button type="button" className="btn btn-sm" onClick={handleKeepPreview}>
                  Keep
                </button>
              </div>
            ) : (unsaved || isShared) && (
              <div className="unsaved-bar">
                <span>{isShared ? "From a shared link" : "Unsaved changes"}</span>
                {unsaved && (
                  <button type="button" className="btn btn-sm" onClick={handleRevert}>
                    <RotateCcw size={12} />
                    Revert
                  </button>
                )}
                <button type="button" className="btn btn-sm btn-primary" onClick={() => handleSaveCharacter(activeCharacter)}>
                  <Save size={12} />
                  {activeCharacterBase.builtIn && !isShared ? "Save as new" : "Save"}
                </button>
              </div>
            )}
          </div>

          {activeTab === "character" && (
            <CharacterTab
              characters={characters}
              activeCharacter={activeCharacter}
              activeFeeling={activeFeelingName}
              isAtRestingMood={isAtRestingMood}
              footerSlot={footerSlot}
              activeFraming={framing}
              activeForm={liveState.form}
              onSelectCharacter={handleSelectCharacter}
              onUpdateActiveCharacter={handleUpdateActiveCharacter}
              onSaveCharacter={handleSaveCharacter}
              onDeleteCharacter={handleDeleteCharacter}
              onImportCharacter={(imp) => {
                const undo = rememberCharacter();
                setCustomCharacters((prev) => [...prev, imp]);
                setActiveCharId(imp.id);
                dropChanges();
                showCharacter(imp);
                showResting();
                showToast(`Imported "${imp.name}"`, unsaved ? undo : undefined, true);
              }}
              onRandomize={handleRandomize}
              onPreviewAngle={(nextGaze, nextFraming, nextForm) => {
                setActiveDomTarget(null);
                setGaze(nextGaze);
                setFraming(nextFraming);
                visi.form(nextForm);
              }}
              onPreviewFeeling={handleFeelNamed}
              onShowResting={() => visi.feel(null)}
              editing={editingCharacter}
              unsaved={unsaved || previewing}
              onEditingChange={(next) => {
                if (next) showResting();
                setEditingCharacter(next);
              }}
              onToast={showToast}
            />
          )}

          {activeTab === "gaze" && (
            <GazeTab
              character={activeCharacter}
              activeFeeling={activeFeelingName}
              gaze={gaze}
              followPointer={followPointer}
              showDomTargets={showDomTargets}
              activeDomTarget={activeDomTarget}
              framing={framing}
              form={liveState.form}
              still={still}
              onGazeChange={setGaze}
              onFollowPointerChange={setFollowPointer}
              onShowDomTargetsChange={setShowDomTargets}
              onSelectDomTarget={setActiveDomTarget}
              onFramingChange={setFraming}
              onFormChange={(f) => visi.form(f)}
              onStillChange={setStill}
              onResetPose={() => {
                setGaze(null);
                setActiveDomTarget(null);
                setFraming("bust");
                visi.form("figure");
                setStill(false);
              }}
            />
          )}

          {activeTab === "feelings" && (
            <FeelingsTab
              character={activeCharacter}
              currentPad={currentPad}
              isAtRestingMood={isAtRestingMood}
              holdRemainingSec={holdRemainingSec}
              overSec={overSec}
              holdEnabled={holdEnabled}
              holdSec={holdSec}
              settleMotion={settleMotion}
              onOverChange={setOverSec}
              onHoldEnabledChange={setHoldEnabled}
              onHoldSecChange={setHoldSec}
              onSettleMotionChange={setSettleMotion}
              onFeelNamed={handleFeelNamed}
              onFeelPad={handleFeelPad}
              onClearFeeling={() => visi.feel(null, { over: overSec })}
              onSetRestingMood={(mood) => {
                handleUpdateActiveCharacter({ restingMood: mood });
                showToast(`Resting mood set to ${mood}`);
              }}
            />
          )}

          {activeTab === "actions" && (
            <ActionsTab
              visi={visi}
              activity={liveState.activity}
              form={liveState.form}
              ballWhileWorking={ballWhileWorking}
              voiceMode={voiceMode}
              voiceLevel={voiceLevel}
              voiceNow={voiceNow}
              presets={presets}
              onSetActivity={applyActivity}
              onBallWhileWorkingChange={setBallWhileWorking}
              onFormChange={(f) => visi.form(f)}
              onVoiceModeChange={setVoiceMode}
              onVoiceLevelChange={setVoiceLevel}
              onTriggerAccent={handleTriggerAccent}
              onLoadPreset={(item) => {
                try {
                  loadOnStage(item.preset);
                  showToast(`Loaded "${item.name}"`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Could not load preset");
                }
              }}
              onSaveCurrentPreset={(name) => {
                const saved: NamedPreset = {
                  id: newId("preset"),
                  name,
                  preset: {
                    feeling: isAtRestingMood ? activeFeelingName : currentPad,
                    activity: liveState.activity,
                    spikiness: Number(liveState.spikiness.toFixed(2)),
                    head: liveState.head,
                    body: liveState.body,
                  },
                };
                setCustomPresets((prev) => [...prev, saved]);
                showToast(`Saved preset "${name}"`);
              }}
              onDeletePreset={(id) => {
                const at = customPresets.findIndex((p) => p.id === id);
                const removed = customPresets[at];
                setCustomPresets((prev) => prev.filter((p) => p.id !== id));
                showToast(`Deleted "${removed.name}"`, () => setCustomPresets((prev) => prev.toSpliced(at, 0, removed)));
              }}
              onImportPreset={(item) => setCustomPresets((prev) => [...prev, item])}
              onToast={showToast}
            />
          )}

          {activeTab === "timeline" && (
            <TimelineTab
              character={activeCharacter}
              clips={clips}
              activeClip={activeClip}
              playing={clipPlaying}
              loop={clipLoop}
              speed={clipSpeed}
              currentTime={clipTime}
              isShared={activeClip.id === SHARED_ID}
              onSelectClip={(id) => {
                rewindClip();
                setActiveClipId(id);
              }}
              onUpdateClip={(updated) => {
                setCustomClips((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
              }}
              onCreateClip={(created, how) => {
                if (!how?.keepPlayhead) rewindClip();
                setCustomClips((prev) => [...prev.filter((c) => !how?.replacesShared || c.id !== SHARED_ID), created]);
                setActiveClipId(created.id);
              }}
              onDeleteClip={(id) => {
                const at = customClips.findIndex((c) => c.id === id);
                const removed = customClips[at];
                rewindClip();
                setCustomClips((prev) => prev.filter((c) => c.id !== id));
                setActiveClipId(BUILT_IN_CLIPS[0].id);
                showToast(`Deleted "${removed.name}"`, () => {
                  setCustomClips((prev) => prev.toSpliced(at, 0, removed));
                  setActiveClipId(id);
                });
              }}
              onTogglePlay={togglePlayOrStill}
              onSeek={seekClip}
              onToggleLoop={() => setClipLoop((l) => !l)}
              onSpeedChange={setClipSpeed}
              onCopyDraftLink={handleCopyShareUrl}
              onOpenShortcuts={() => setShowShortcuts(true)}
              onToast={showToast}
            />
          )}

          {activeTab === "export" && (
            <ExportTab
              character={activeCharacter}
              characters={characters}
              presets={presets}
              clips={clips}
              liveState={liveState}
              feeling={isAtRestingMood ? null : currentPad}
              activity={liveState.activity}
              form={liveState.form}
              framing={framing}
              followPointer={followPointer}
              ballWhileWorking={ballWhileWorking}
              gaze={gaze}
              still={still}
              onCopyShareUrl={handleCopyShareUrl}
              onImportLibrary={(library) => {
                setCustomCharacters((prev) => [...prev, ...library.characters]);
                setCustomPresets((prev) => [...prev, ...library.presets]);
                setCustomClips((prev) => [...prev, ...library.clips]);
                showToast(
                  `Added ${library.characters.length} avatars, ${library.presets.length} presets, ${library.clips.length} clips`,
                );
              }}
              onLoadStateJson={(jsonText) => {
                try {
                  const parsed = JSON.parse(jsonText) as VisiState;
                  loadOnStage(parsed);
                  showToast("Applied state via visi.load()");
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Invalid state JSON");
                }
              }}
              onOpenPhotoMode={openPhotoMode}
              onOpenDocs={() => setShowDocs(true)}
              onToast={showToast}
            />
          )}
        </div>

        {/* The builder puts its buttons here, below the part that scrolls. */}
        <div ref={setFooterSlot} />

        <TransportBar
          character={activeCharacter}
          activeTab={activeTab}
          activity={liveState.activity}
          feelingLabel={feelingLabel}
          activeFeelingName={activeFeelingName}
          isAtRestingMood={isAtRestingMood}
          form={liveState.form}
          still={still}
          clipName={activeClip.name}
          clipPlaying={clipPlaying}
          clipTime={clipTime}
          clipDuration={activeClip.duration}
          holdRemainingSec={holdRemainingSec}
          holdTotalSec={holdSec}
          onSelectTab={setActiveTab}
          onTogglePlayOrStill={togglePlayOrStill}
          onStopAll={() => {
            rewindClip();
            setStill(false);
            setGaze(null);
            setActiveDomTarget(null);
            setVoiceMode("auto");
            visi.idle();
            visi.form("figure");
            visi.feel(null);
          }}
          onQuickFeel={(f) => {
            if (f === null) visi.feel(null, { over: overSec });
            else handleFeelNamed(f);
          }}
          onQuickAccent={(kind) => handleTriggerAccent(kind, { size: 1.15 }, true)}
          onToggleBall={() => visi.form(liveState.form === "ball" ? "figure" : "ball")}
        />
      </main>

      {showHelp && <HelpModal activeTab={activeTab} onSelectTab={setActiveTab} onClose={() => setShowHelp(false)} />}
      {showDocs && <DocsModal onClose={() => setShowDocs(false)} />}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
      <Toast message={toast} onDone={clearToast} />
    </div>
  );
}
