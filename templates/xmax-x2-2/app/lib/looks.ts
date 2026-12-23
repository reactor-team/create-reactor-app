// The ready-made edits, and the rules for moving from one to another.
//
// A look is everything one edit needs: what to stream into `source`, the
// prompt, and an optional reference image. This module has no imports, so
// `node --test` runs its tests without an install.

/** A position on the video, as fractions of its width and height. */
export interface Point {
  x: number;
  y: number;
}

/** What the app streams into the model's `source` track. */
export type SourceChoice =
  { kind: "camera" } | { kind: "clip"; url: string } | { kind: "image"; url: string };

export type LookGroup = "wear" | "become" | "drag";

export interface Look {
  id: string;
  title: string;
  /** "own" is the look a person writes in the "Make your own look" panel. */
  group: LookGroup | "own";
  prompt: string;
  /** The picture on the tile, and on the stage before a session. */
  poster: string | null;
  /** The image sent with `set_reference_image`. */
  reference: string | null;
  source: SourceChoice;
  /** Where to press, and where to pull. Only drives the hint on the stage. */
  path?: [Point, Point];
}

export const LOOK_GROUPS: readonly { id: LookGroup; label: string }[] = [
  { id: "wear", label: "Virtual try-on" },
  { id: "become", label: "Character swap" },
  { id: "drag", label: "Drag control" },
];

const picture = (name: string) => `/looks/${name}.jpg`;

// How the prompts are written:
//   - name one concrete subject, and say what stays still;
//   - say what follows "the drag trajectory", so a drag has something to move.

// Two pictures: the tile shows a person in the garment, and the model gets
// the garment alone.
const wear = (id: string, title: string, garment: string): Look => ({
  id,
  title,
  group: "wear",
  prompt: `Replace only the central person's top with the ${garment} from the reference image. The ${garment} follows the person's movement. Anything dragged follows the drag trajectory. Preserve the face, hair, and background.`,
  poster: picture(id),
  reference: picture(`${id}-reference`),
  source: { kind: "camera" },
});

// One picture: the character is both the tile and the reference.
const become = (id: string, title: string, character: string): Look => ({
  id,
  title,
  group: "become",
  prompt: `Replace the person in the center with the ${character} from the reference image. Anything dragged follows the drag trajectory. Preserve the person's pose and movement. Keep the room and camera unchanged.`,
  poster: picture(id),
  reference: picture(id),
  source: { kind: "camera" },
});

// No reference: the picture itself is the source video.
const drag = (
  id: string,
  title: string,
  prompt: string,
  path: [Point, Point]
): Look => ({
  id,
  title,
  group: "drag",
  prompt,
  poster: picture(id),
  reference: null,
  source: { kind: "image", url: picture(id) },
  path,
});

export const LOOKS: readonly Look[] = [
  wear("sequin-blazer", "Sequins", "green sequin blazer"),
  wear("silver-puffer", "Puffer", "silver puffer jacket"),
  wear(
    "astronaut-suit",
    "Astronaut",
    "padded white jacket with a metal collar"
  ),
  wear("racing-leathers", "Racer", "cream racing jacket"),
  become("red-panda", "Red panda", "red panda in a mustard sweater"),
  become("marble-statue", "Statue", "white marble statue"),
  become("tin-robot", "Robot", "copper and mint tin robot"),
  become("moss-troll", "Troll", "moss-covered forest troll"),
  drag(
    "goldfish",
    "Goldfish",
    "The goldfish swims along the drag trajectory and its fins trail behind it. Keep the water, plants, and camera fixed.",
    [
      { x: 0.42, y: 0.5 },
      { x: 0.78, y: 0.34 },
    ]
  ),
  drag(
    "paper-glider",
    "Glider",
    "The single red paper glider glides along the drag trajectory, level, with its nose pointing right. Its folded paper shape stays the same. The sky behind it stays empty. Keep the city and camera fixed.",
    [
      { x: 0.36, y: 0.48 },
      { x: 0.74, y: 0.28 },
    ]
  ),
  drag(
    "toy-car",
    "Toy car",
    "The yellow toy car drives along the drag trajectory with its wheels on the table. Keep the table, room, and camera fixed.",
    [
      { x: 0.32, y: 0.52 },
      { x: 0.7, y: 0.6 },
    ]
  ),
];

/** The look built from the "Make your own look" panel. */
export const ownLook = (
  prompt: string,
  reference: string | null,
  source: SourceChoice
): Look => ({
  id: "own",
  title: "Your look",
  group: "own",
  prompt,
  poster: source.kind === "image" ? source.url : null,
  reference,
  source,
});

/** The prompt to send. An own look with an empty prompt gets one that suits
 *  its source and reference; the panel shows the same text as a placeholder. */
export function promptFor(look: Look): string {
  const written = look.prompt.trim();
  if (written) return written;
  const onCamera = look.source.kind === "camera";
  if (look.reference) {
    return onCamera
      ? "Replace the person in the center with the character from the reference image. Anything dragged follows the drag trajectory. Preserve the person's pose and movement. Keep the room and camera unchanged."
      : "Replace the subject in the center with the character from the reference image. Anything dragged follows the drag trajectory. Preserve the subject's pose and movement. Keep the background and camera unchanged.";
  }
  return onCamera
    ? "The person wears a tall blue wizard's hat with silver stars, and the hat follows the head. Anything dragged follows the drag trajectory. Preserve the person's face, clothing, room, and camera."
    : "The dragged subject follows the drag trajectory. Keep everything else and the camera fixed.";
}

export const sameSource = (a: SourceChoice, b: SourceChoice): boolean =>
  a.kind === b.kind &&
  (a.kind === "camera" || b.kind === "camera" || a.url === b.url);

/** Whether the model has to be reset between two looks. Most changes apply to
 *  the running edit. These do not:
 *   - a new source, or the old one's frames would start the new edit;
 *   - dropping the reference image, which only `reset` clears;
 *   - a character to a garment: the character hides the face to keep. */
export const needsReset = (from: Look | null, to: Look): boolean =>
  from !== null &&
  (!sameSource(from.source, to.source) ||
    (from.reference !== null && to.reference === null) ||
    (from.group === "become" && to.group === "wear"));

/** The camera is shown as a mirror, so its drag points are flipped back
 *  before they are sent. */
export const mirrored = ({ x, y }: Point): Point => ({ x: 1 - x, y });
