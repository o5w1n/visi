import type {
  AccentName,
  AccentSettings,
  Activity,
  BodyName,
  Colours,
  FeelingName,
  FigureName,
  Form,
  HeadName,
  Pad,
  Preset,
  Vec,
  VisiState,
} from "visi-react";
import type { Params } from "@visi-core/data.ts";

export type TabId = "character" | "gaze" | "feelings" | "actions" | "timeline" | "export";

export type Framing = "bust" | "face";

/** The id of the avatar or clip that came from a share link. It is not saved until the user saves a copy. */
export const SHARED_ID = "shared";

export type CharacterProfile = {
  id: string;
  name: string;
  builtIn?: boolean;
  figure?: FigureName;
  head: HeadName;
  body: BodyName;
  spikiness: number;
  restingMood: FeelingName | Pad;
  colours?: Colours;
  params?: Partial<Params>;
};

export type NamedPreset = {
  id: string;
  name: string;
  description?: string;
  builtIn?: boolean;
  /** A preset, or a whole state copied from `visi.state`. `visi.load` takes both. */
  preset: Preset | VisiState;
};

export type TrackKind = "feeling" | "activity" | "accent" | "form" | "spikiness" | "gaze";

export type ClipKeyframe = {
  id: string;
  time: number; // seconds
  track: TrackKind;
  feeling?: FeelingName | Pad | null;
  feelingOver?: number;
  activity?: Activity;
  accent?: AccentName;
  accentSettings?: AccentSettings;
  form?: Form;
  spikiness?: number;
  gaze?: Vec | null;
};

export type ChoreographyClip = {
  id: string;
  name: string;
  description?: string;
  builtIn?: boolean;
  duration: number;
  keyframes: ClipKeyframe[];
};

export type PhotoBgStyle = "transparent" | "solid" | "linear" | "radial";

export type PhotoSettings = {
  framing: Framing;
  offsetX: number; // -100 to 100 px equivalent %
  offsetY: number;
  zoom: number; // 40 to 220 (%)
  radius: number; // 0 to 50 (%)
  bgStyle: PhotoBgStyle;
  bgColor1: string;
  bgColor2: string;
  bgAngle: number; // degrees for linear gradient
  resolution: 512 | 1024 | 2048;
  format: "png" | "webp" | "webm";
};

/** What the stage shows besides the avatar, so a reload can bring it back. */
export type Moment = {
  feeling: VisiState["feeling"];
  activity: Activity;
  form: Form;
  gaze: Vec | null;
  clipId: string | null;
};

export type SharePayload = {
  v: 1;
  character: Omit<CharacterProfile, "id" | "builtIn">;
  feeling?: FeelingName | Pad | null;
  activity?: Activity;
  form?: Form;
  framing?: Framing;
  gaze?: Vec | null;
  clip?: ChoreographyClip;
};
