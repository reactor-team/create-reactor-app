import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import {
  LOOKS,
  mirrored,
  needsReset,
  ownLook,
  promptFor,
  sameSource,
} from "./looks.ts";

const look = (id) => LOOKS.find((each) => each.id === id);
const camera = { kind: "camera" };
const image = { kind: "image", url: "/a.jpg" };

test("every picture a look names is in public/", () => {
  for (const { poster, reference } of LOOKS) {
    for (const path of [poster, reference].filter(Boolean)) {
      const file = new URL(`../../public${path}`, import.meta.url);
      assert.ok(existsSync(file), path);
    }
  }
});

test("every ready-made prompt fits the model's 1000 characters", () => {
  for (const each of LOOKS) assert.ok(promptFor(each).length <= 1000, each.id);
});

test("two images are the same source only when they are the same picture", () => {
  assert.equal(sameSource(image, { ...image }), true);
  assert.equal(sameSource(image, { kind: "image", url: "/b.jpg" }), false);
  assert.equal(sameSource(image, { kind: "clip", url: "/a.jpg" }), false);
});

test("the first look needs no reset", () => {
  assert.equal(needsReset(null, look("goldfish")), false);
});

test("a garment changes to a garment or a character in place", () => {
  const from = look("sequin-blazer");
  assert.equal(needsReset(from, look("silver-puffer")), false);
  assert.equal(needsReset(from, look("red-panda")), false);
});

test("a character changes to a garment through a reset", () => {
  assert.equal(needsReset(look("red-panda"), look("sequin-blazer")), true);
});

test("dropping the reference image resets", () => {
  const from = ownLook("a", "/ref.jpg", camera);
  assert.equal(needsReset(from, ownLook("a", null, camera)), true);
});

test("another picture resets, with no reference on either side", () => {
  assert.equal(needsReset(look("goldfish"), look("toy-car")), true);
});

test("a new prompt alone does not reset", () => {
  const from = ownLook("a", null, camera);
  assert.equal(needsReset(from, ownLook("b", null, camera)), false);
});

test("a written prompt is sent as written, without its outer spaces", () => {
  assert.equal(promptFor(ownLook("  a red hat ", null, camera)), "a red hat");
});

test("an empty prompt is replaced to suit the reference and the source", () => {
  assert.match(promptFor(ownLook(" ", "/r.jpg", camera)), /reference image/);
  assert.match(promptFor(ownLook("", null, camera)), /wizard's hat/);
  assert.match(promptFor(ownLook("", null, image)), /^The dragged subject/);
});

test("mirroring flips x and keeps y", () => {
  assert.deepEqual(mirrored({ x: 0.25, y: 0.4 }), { x: 0.75, y: 0.4 });
});
