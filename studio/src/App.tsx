import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { HelpCircle } from "lucide-react";
import {
  createVisi,
  useVisi,
  type AccentName,
  type AccentSettings,
  type Activity,
  type FeelingName,
  type Form,
  type Pad,
  type Vec,
  type VisiState,
  type VisiStore,
} from "visi-react";
import { nearestFeeling } from "@visi-core/pad.ts";
import { figureName, randomPair } from "@visi-core/parts/figure.ts";
import { LISTENING_ACCENTS } from "@visi-core/accents.ts";
import {
  BUILT_IN_CHARACTERS,
  BUILT_IN_CLIPS,
  BUILT_IN_PRESETS,
  FEELING_NAMES,
} from "./data/catalog.ts";
import type { CharacterProfile, ChoreographyClip, Framing, NamedPreset, PhotoSettings, TabId } from "./types.ts";
import { buildShareUrl, copyToClipboard, readShareFromHash } from "./engine/urlHash.ts";
import { Stage } from "./components/Stage.tsx";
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

function loadStored<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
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
  const initialShare = useMemo(() => readShareFromHash(), []);

  // Collections
  const [customCharacters, setCustomCharacters] = useState<CharacterProfile[]>(() => {
    const stored = loadStored<CharacterProfile>(LS_CHARS);
    if (initialShare?.character) {
      return [
        {
          ...initialShare.character,
          id: "shared-url-char",
          builtIn: false,
        },
        ...stored,
      ];
    }
    return stored;
  });

  const [customPresets, setCustomPresets] = useState<NamedPreset[]>(() => loadStored<NamedPreset>(LS_PRESETS));

  const [customClips, setCustomClips] = useState<ChoreographyClip[]>(() => {
    const stored = loadStored<ChoreographyClip>(LS_CLIPS);
    if (initialShare?.clip) {
      return [{ ...initialShare.clip, id: "shared-url-clip", builtIn: false }, ...stored];
    }
    return stored;
  });

  const characters = useMemo(() => [...BUILT_IN_CHARACTERS, ...customCharacters], [customCharacters]);
  const presets = useMemo(() => [...BUILT_IN_PRESETS, ...customPresets], [customPresets]);
  const clips = useMemo(() => [...BUILT_IN_CLIPS, ...customClips], [customClips]);

  // Active character (editable draft overlay on active selection)
  const [activeCharId, setActiveCharId] = useState<string>(() =>
    initialShare?.character ? "shared-url-char" : "builtin-visitor",
  );
  const activeCharacterBase = characters.find((c) => c.id === activeCharId) ?? BUILT_IN_CHARACTERS[1];
  const [draftOverrides, setDraftOverrides] = useState<Partial<CharacterProfile>>({});
  const activeCharacter: CharacterProfile = useMemo(
    () => ({ ...activeCharacterBase, ...draftOverrides }),
    [activeCharacterBase, draftOverrides],
  );

  // Navigation & overlays
  const [activeTab, setActiveTab] = useState<TabId>("character");
  const drawerScrollRef = useRef<HTMLDivElement | null>(null);
  const [photoMode, setPhotoMode] = useState(false);

  useEffect(() => {
    if (drawerScrollRef.current) drawerScrollRef.current.scrollTop = 0;
  }, [activeTab]);
  const [showHelp, setShowHelp] = useState(false);
  const [showDocs, setShowDocs] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2400);
    return () => clearTimeout(id);
  }, [toast]);

  // Persist custom items
  useEffect(() => {
    try {
      localStorage.setItem(LS_CHARS, JSON.stringify(customCharacters.filter((c) => c.id !== "shared-url-char")));
    } catch {
      // ignore quota
    }
  }, [customCharacters]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_PRESETS, JSON.stringify(customPresets));
    } catch {
      // ignore
    }
  }, [customPresets]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_CLIPS, JSON.stringify(customClips.filter((c) => c.id !== "shared-url-clip")));
    } catch {
      // ignore
    }
  }, [customClips]);

  // View & store options
  const [framing, setFraming] = useState<Framing>(initialShare?.framing ?? "bust");
  const [still, setStill] = useState(false);
  const [followPointer, setFollowPointer] = useState(true);
  const [ballWhileWorking, setBallWhileWorking] = useState(true);
  const [gaze, setGaze] = useState<Vec | null>(initialShare?.gaze ?? null);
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
    if (initialShare?.activity) {
      const m: Record<Activity, () => void> = {
        idle: store.idle,
        listening: store.listen,
        thinking: store.think,
        speaking: store.speak,
        working: store.work,
      };
      m[initialShare.activity]();
    }
    if (initialShare?.form) store.form(initialShare.form);
    return store;
  });

  const liveState = useVisi(visi);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
  const [voiceLevel, setVoiceLevel] = useState(0);

  useEffect(() => {
    if (voiceMode === "auto") {
      visi.voice(null);
      setVoiceLevel(0);
      return;
    }
    if (voiceMode === "manual") {
      visi.voice(voiceLevel);
      return;
    }
    if (voiceMode === "synth") {
      let raf = 0;
      const start = performance.now();
      const loop = (now: number) => {
        const t = (now - start) / 1000;
        // Organic syllable-like loudness envelope
        const phrase = Math.sin(t * 2.1) > -0.35 ? 1 : 0.15;
        const syll = 0.5 + 0.5 * Math.sin(t * 14.5 + Math.sin(t * 4.3));
        const lvl = Math.min(1, Math.max(0, phrase * (0.2 + 0.78 * syll)));
        visi.voice(lvl);
        setVoiceLevel(lvl);
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(raf);
        visi.voice(null);
      };
    }
    if (voiceMode === "mic") {
      let stopped = false;
      let stream: MediaStream | null = null;
      let audioCtx: AudioContext | null = null;
      let raf = 0;
      navigator.mediaDevices
        ?.getUserMedia({ audio: true })
        .then((s) => {
          if (stopped) {
            s.getTracks().forEach((tr) => tr.stop());
            return;
          }
          stream = s;
          audioCtx = new AudioContext();
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          audioCtx.createMediaStreamSource(s).connect(analyser);
          const data = new Uint8Array(analyser.frequencyBinCount);
          const measure = () => {
            if (stopped) return;
            analyser.getByteTimeDomainData(data);
            let sum = 0;
            for (let i = 0; i < data.length; i++) {
              const v = (data[i] - 128) / 128;
              sum += v * v;
            }
            const rms = Math.sqrt(sum / data.length);
            const lvl = Math.min(1, rms * 5.5);
            visi.voice(lvl);
            setVoiceLevel(lvl);
            raf = requestAnimationFrame(measure);
          };
          raf = requestAnimationFrame(measure);
        })
        .catch(() => {
          showToast("Microphone permission unavailable.");
          setVoiceMode("auto");
        });

      return () => {
        stopped = true;
        cancelAnimationFrame(raf);
        stream?.getTracks().forEach((tr) => tr.stop());
        audioCtx?.close().catch(() => {});
        visi.voice(null);
      };
    }
  }, [voiceMode, voiceLevel, visi, showToast]);

  // Choreography Timeline playback engine
  const [activeClipId, setActiveClipId] = useState<string>(() =>
    initialShare?.clip ? "shared-url-clip" : BUILT_IN_CLIPS[0].id,
  );
  const activeClip = clips.find((c) => c.id === activeClipId) ?? BUILT_IN_CLIPS[0];
  const [clipPlaying, setClipPlaying] = useState(false);
  const [clipLoop, setClipLoop] = useState(true);
  const [clipSpeed, setClipSpeed] = useState(1);
  const [clipTime, setClipTime] = useState(0);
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
    (kf: ChoreographyClip["keyframes"][number]) => {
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
          if (kf.spikiness !== undefined) {
            visi.setSpikiness(kf.spikiness);
            setDraftOverrides((prev) => ({ ...prev, spikiness: kf.spikiness }));
          }
          break;
        case "gaze":
          setActiveDomTarget(null);
          setGaze(kf.gaze ?? null);
          break;
      }
    },
    [visi, applyActivity],
  );

  // Seek applies cumulative state up to `targetTime`
  const seekClip = useCallback(
    (targetTime: number) => {
      const clamped = Math.max(0, Math.min(activeClip.duration, targetTime));
      setClipTime(clamped);
      const sorted = [...activeClip.keyframes].sort((a, b) => a.time - b.time);
      const nextFired = new Set<string>();
      for (const kf of sorted) {
        if (kf.time <= clamped + 0.005) {
          nextFired.add(kf.id);
          if (kf.track !== "accent" || Math.abs(kf.time - clamped) < 0.08) {
            fireKeyframe(kf);
          }
        }
      }
      firedRef.current = nextFired;
    },
    [activeClip, fireKeyframe],
  );

  useEffect(() => {
    if (!clipPlaying) return;
    setStill(false);
    let raf = 0;
    let last = performance.now();
    let t = clipTime;
    const sorted = [...activeClip.keyframes].sort((a, b) => a.time - b.time);

    const step = (now: number) => {
      const dt = Math.min((now - last) / 1000, 0.1) * clipSpeed;
      last = now;
      t += dt;
      if (t >= activeClip.duration) {
        if (clipLoop) {
          t = 0;
          firedRef.current.clear();
        } else {
          setClipTime(activeClip.duration);
          setClipPlaying(false);
          return;
        }
      }
      for (const kf of sorted) {
        if (kf.time <= t && !firedRef.current.has(kf.id)) {
          firedRef.current.add(kf.id);
          fireKeyframe(kf);
        }
      }
      setClipTime(t);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clipPlaying, clipSpeed, clipLoop, activeClip]);

  // Derived active feeling info
  const currentPad: Pad = liveState.feeling ?? liveState.restingMood;
  const activeFeelingName = nearestFeeling(currentPad);
  const isAtRestingMood = liveState.feeling === null;
  const feelingLabel = isAtRestingMood ? `resting (${activeFeelingName})` : activeFeelingName;

  // Handlers
  const handleSelectCharacter = (id: string) => {
    const picked = characters.find((c) => c.id === id);
    if (!picked) return;
    setActiveCharId(id);
    setDraftOverrides({});
    visi.character({ head: picked.head, body: picked.body });
    visi.setSpikiness(picked.spikiness);
    visi.setRestingMood(picked.restingMood);
  };

  const handleUpdateActiveCharacter = (patch: Partial<CharacterProfile>) => {
    setDraftOverrides((prev) => ({ ...prev, ...patch }));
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
    const clean: CharacterProfile = {
      ...profile,
      builtIn: false,
      id: asNew || profile.builtIn ? `custom-${Date.now()}` : profile.id,
      name: profile.name.trim() || "Custom Visi",
    };
    setCustomCharacters((prev) => {
      const exists = prev.some((c) => c.id === clean.id);
      return exists ? prev.map((c) => (c.id === clean.id ? clean : c)) : [...prev, clean];
    });
    setActiveCharId(clean.id);
    setDraftOverrides({});
  };

  const handleDeleteCharacter = (id: string) => {
    setCustomCharacters((prev) => prev.filter((c) => c.id !== id));
    if (activeCharId === id) {
      handleSelectCharacter(BUILT_IN_CHARACTERS[1].id);
    }
    showToast("Character deleted");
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
    const pair = randomPair({ head: activeCharacter.head, body: activeCharacter.body });
    const fig = figureName(pair);
    const randomFeeling = FEELING_NAMES[Math.floor(Math.random() * FEELING_NAMES.length)];
    const randomSpike = Number((Math.random() * 0.85).toFixed(2));
    handleUpdateActiveCharacter({
      head: pair.head,
      body: pair.body,
      figure: fig ?? undefined,
      spikiness: randomSpike,
    });
    visi.feel(randomFeeling, { over: 0.45 });
    showToast(`${fig ? fig : `${pair.head} + ${pair.body}`} · ${randomFeeling}`);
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
      clip: !activeClip.builtIn ? activeClip : undefined,
    });
    try {
      if (url.startsWith("http")) window.history.replaceState(null, "", url);
    } catch {
      // ignore in opaque-origin sandboxed iframes
    }
    const ok = await copyToClipboard(url);
    showToast(ok ? "Shareable link copied to clipboard!" : "Updated URL hash for sharing!");
  };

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
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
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
        {toast && <div className="toast">{toast}</div>}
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
        onOpenPhotoMode={() => {
          setPhotoSettings((prev) => ({ ...prev, framing }));
          setPhotoMode(true);
        }}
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
          </div>

          {activeTab === "character" && (
            <CharacterTab
              characters={characters}
              activeCharacter={activeCharacter}
              activeFeeling={activeFeelingName}
              activeFraming={framing}
              activeForm={liveState.form}
              onSelectCharacter={handleSelectCharacter}
              onUpdateActiveCharacter={handleUpdateActiveCharacter}
              onSaveCharacter={handleSaveCharacter}
              onDeleteCharacter={handleDeleteCharacter}
              onImportCharacter={(imp) => {
                setCustomCharacters((prev) => [...prev, imp]);
                setActiveCharId(imp.id);
                setDraftOverrides({});
                visi.character({ head: imp.head, body: imp.body });
                visi.setSpikiness(imp.spikiness);
                visi.setRestingMood(imp.restingMood);
              }}
              onRandomize={handleRandomize}
              onPreviewAngle={(nextGaze, nextFraming, nextForm) => {
                setActiveDomTarget(null);
                setGaze(nextGaze);
                setFraming(nextFraming);
                visi.form(nextForm);
              }}
              onPreviewFeeling={handleFeelNamed}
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
              presets={presets}
              onSetActivity={applyActivity}
              onBallWhileWorkingChange={setBallWhileWorking}
              onFormChange={(f) => visi.form(f)}
              onVoiceModeChange={setVoiceMode}
              onVoiceLevelChange={setVoiceLevel}
              onTriggerAccent={handleTriggerAccent}
              onLoadPreset={(item) => {
                try {
                  visi.load(item.preset);
                  if (item.preset.spikiness !== undefined) {
                    setDraftOverrides((prev) => ({ ...prev, spikiness: item.preset.spikiness }));
                  }
                  showToast(`Loaded "${item.name}"`);
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Could not load preset");
                }
              }}
              onSaveCurrentPreset={(name) => {
                const saved: NamedPreset = {
                  id: `preset-${Date.now()}`,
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
                setCustomPresets((prev) => prev.filter((p) => p.id !== id));
                showToast("Preset deleted");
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
              onSelectClip={(id) => {
                setClipPlaying(false);
                setActiveClipId(id);
                setClipTime(0);
                firedRef.current.clear();
              }}
              onUpdateClip={(updated) => {
                setCustomClips((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
              }}
              onCreateClip={(created) => {
                setCustomClips((prev) => [...prev, created]);
                setActiveClipId(created.id);
                setClipTime(0);
                firedRef.current.clear();
              }}
              onDeleteClip={(id) => {
                setClipPlaying(false);
                setCustomClips((prev) => prev.filter((c) => c.id !== id));
                setActiveClipId(BUILT_IN_CLIPS[0].id);
              }}
              onTogglePlay={() => {
                if (!clipPlaying && clipTime >= activeClip.duration - 0.05) {
                  firedRef.current.clear();
                  setClipTime(0);
                }
                setClipPlaying((p) => !p);
              }}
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
              onLoadStateJson={(jsonText) => {
                try {
                  const parsed = JSON.parse(jsonText) as VisiState;
                  visi.load(parsed);
                  setDraftOverrides((prev) => ({
                    ...prev,
                    head: parsed.head ?? prev.head,
                    body: parsed.body ?? prev.body,
                    spikiness: parsed.spikiness ?? prev.spikiness,
                  }));
                  showToast("Applied state via visi.load()");
                } catch (err) {
                  showToast(err instanceof Error ? err.message : "Invalid state JSON");
                }
              }}
              onOpenPhotoMode={() => {
                setPhotoSettings((prev) => ({ ...prev, framing }));
                setPhotoMode(true);
              }}
              onOpenDocs={() => setShowDocs(true)}
              onToast={showToast}
            />
          )}
        </div>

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
          onTogglePlayOrStill={() => {
            if (clipPlaying) setClipPlaying(false);
            else if (activeTab === "timeline") {
              if (clipTime >= activeClip.duration - 0.05) {
                firedRef.current.clear();
                setClipTime(0);
              }
              setClipPlaying(true);
            } else {
              setStill((s) => !s);
            }
          }}
          onStopAll={() => {
            setClipPlaying(false);
            setClipTime(0);
            firedRef.current.clear();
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
      {toast && <div className="toast">{toast}</div>}
    </div>
  );
}
