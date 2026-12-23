import type { SourceChoice } from "./looks";

// The model edits whatever arrives on its `source` track. This module turns a
// choice (camera, clip or image) into a live video track to publish there.
// Nothing is uploaded: a clip or an image is drawn to a canvas, and the canvas
// is streamed.

export interface OpenSource {
  from: SourceChoice;
  stream: MediaStream;
  track: MediaStreamTrack;
  /** Stops the track, and the camera light with it. */
  close: () => void;
}

const FPS = 24;
// Clips and images are center-cropped to 16:9, so the output is 16:9 too.
const WIDTH = 1280;
const HEIGHT = 720;

export function openSource(from: SourceChoice): Promise<OpenSource> {
  if (from.kind === "camera") return openCamera(from);
  return from.kind === "clip"
    ? openClip(from, from.url)
    : openImage(from, from.url);
}

function sourceOf(
  from: SourceChoice,
  stream: MediaStream,
  cleanUp?: () => void
): OpenSource {
  const [track] = stream.getVideoTracks();
  if (!track) throw new Error("This source has no video.");
  // Hold the resolution when bandwidth dips, and drop frames instead.
  track.contentHint = "detail";
  return {
    from,
    stream,
    track,
    close: () => {
      cleanUp?.();
      stream.getTracks().forEach((each) => each.stop());
    },
  };
}

async function openCamera(from: SourceChoice): Promise<OpenSource> {
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error("The camera needs a page on https or localhost.");
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        width: { ideal: 640 },
        height: { ideal: 360 },
        facingMode: "user",
      },
    });
    return sourceOf(from, stream);
  } catch (error) {
    const name = error instanceof DOMException ? error.name : "";
    if (name === "NotAllowedError")
      throw new Error("Camera blocked. Allow it for this site and try again.");
    if (name === "NotReadableError")
      throw new Error("Another app is using the camera.");
    if (name === "NotFoundError") throw new Error("No camera found.");
    throw error;
  }
}

async function openClip(from: SourceChoice, url: string): Promise<OpenSource> {
  const video = document.createElement("video");
  video.muted = true;
  video.loop = true;
  video.playsInline = true;
  video.src = url;
  try {
    await video.play();
  } catch {
    throw new Error("Couldn't play this clip. Try another one.");
  }
  return streamCanvas(from, video, video.videoWidth, video.videoHeight, () => {
    video.pause();
    video.removeAttribute("src");
    video.load();
  });
}

async function openImage(from: SourceChoice, url: string): Promise<OpenSource> {
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error("Couldn't open this image. Try another one.");
  }
  return streamCanvas(from, image, image.naturalWidth, image.naturalHeight);
}

function streamCanvas(
  from: SourceChoice,
  media: CanvasImageSource,
  width: number,
  height: number,
  cleanUp?: () => void
): OpenSource {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("This browser can't draw to a canvas.");

  const scale = Math.max(WIDTH / width, HEIGHT / height);
  const draw = () =>
    context.drawImage(
      media,
      (WIDTH - width * scale) / 2,
      (HEIGHT - height * scale) / 2,
      width * scale,
      height * scale
    );
  draw();
  // A canvas stream only sends a frame when the canvas is painted, so a still
  // image is painted again for every frame.
  const timer = setInterval(draw, 1000 / FPS);
  return sourceOf(from, canvas.captureStream(FPS), () => {
    clearInterval(timer);
    cleanUp?.();
  });
}
