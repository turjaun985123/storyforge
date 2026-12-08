/**
 * storyforge / character-builder — render: the deterministic SVG
 * frame renderer.
 *
 * UNVERIFIED — CI pending.
 *
 * Source of truth: SPEC-RENDER.md (Batch 16), "SVG frame renderer".
 * renderFrameSvg(story, t) -> string: ONE frame of a story as a
 * complete, self-contained SVG document. The output is a pure
 * function of (story, t): the same story at the same time yields
 * the same bytes in TS and in the Rust mirror, so frames can be
 * pinned byte-for-byte in fixtures (render-golden) and compared
 * across backends without any tolerance.
 *
 * Composition: this module derives NO geometry and NO sampling of
 * its own. It samples the story ONCE through story/sample's
 * sampleStory — which returns the frame's SceneRig (background
 * shapes, placed props by layer, placed cast, drawOrder) plus the
 * active dialogue lines and the sampled, centre-clamped camera
 * state — and then SERIALISES that frame:
 *
 *   <svg ... viewBox="0 0 1080 1920" width="1080" height="1920">
 *   <g transform="translate(540 960) scale(z) translate(-cx -cy)">
 *     ...world: background, back props, cast, front props,
 *        in the frame's drawOrder, entry by entry...
 *   </g>
 *   ...weather (screen space, SPEC-WEATHER §1)...
 *   ...fade overlay (screen space, SPEC-WEATHER §2)...
 *   ...caption (screen space, outside the world group)...
 *   </svg>
 *
 * Weather law (SPEC-WEATHER §1): when the frame's scene carries
 * weather, its elements — scene/weather's weatherElements for the
 * frame's kind at the CLAMPED sample time (the frame is assembled
 * from the active scene, so the frame's `weather` IS the active
 * scene's kind) — are emitted AFTER the world group closes and
 * BEFORE the fade overlay and the caption: weather covers the
 * camera view, black and captions paint over it. Rain streaks
 * serialise as <line> with the fixed paint stroke #FFFFFF,
 * stroke-width 3, opacity 0.35; snow flakes as <circle> with
 * fill #FFFFFF, opacity 0.85. No weather -> no elements at all,
 * so pre-weather frames stay byte-identical.
 *
 * Fade law (SPEC-WEATHER §2): a scene cut may carry a fade
 * duration; the frame then passes through black around the cut.
 * The overlay is a single full-stage black rect whose opacity is
 * story/sample's fadeAlphaAt(story, t) — the triangle law, max
 * over cuts — emitted AFTER the weather group and BEFORE the
 * caption group, so a caption stays readable over the black. When
 * the alpha is 0 (no faded cut near t — including every hard-cut
 * story) NO overlay element is emitted at all, so pre-fade frames
 * stay byte-identical.
 *
 * Paint order law: the frame's SceneRig.drawOrder is iterated
 * literally — 'background' paints the rig's background shapes in
 * array order, 'prop:<id>' paints that placed prop's primitives in
 * authored order, and a cast member's id paints that member's parts
 * via character/renderList's buildRenderList (the ONE ordered list
 * both backends consume), fed with the member's PLACED (stage-space)
 * outlines and its resolved CharacterSpec, so part fills are the
 * render list's fills, in render-list order. The world group is
 * emitted even for the static camera (translate(540 960) scale(1)
 * translate(-540 -960)) — one code path, no special case.
 *
 * Cast draw order note: a PlacedCharacter carries no drawOrder of
 * its own; the part order is the character assembly's canonical
 * order (character/assemble: legs, feet when present, torso, arms,
 * hands, head), reconstructed here from which outlines the placed
 * rig actually has, and handed to buildRenderList as the rig's
 * order — buildRenderList iterates exactly the order it is given
 * and re-derives nothing.
 *
 * Held prop law (SPEC-HELD, Batch 26): when the member's
 * resolved hold at t names a prop kind, the member's elements
 * gain the entry 'held:<kind>' immediately after the handRight
 * part and before the head: the kind's registry primitives
 * transformed by character/renderList's buildHeldPropEntry
 * (prop bottom-centre at the member's stage-space right hand
 * anchor, scale 0.55 * member scale, facing mirror around the
 * anchor), serialised by the same propPrimitiveElement as
 * placed scene props. The placed rig carries no hold field
 * (the hold has no character-spec slot for sampleStory to apply
 * it into), so the renderer resolves the STEP value from the
 * member's authored track itself — activeHoldStateAt, the
 * activeFaceAt scan applied to Keyframe.hold at the clamped
 * sample time. No hold key in effect (or an explicitly empty
 * hand, hold null) -> no entry, so pre-HELD frames stay
 * byte-identical.
 *
 * Held flip law (SPEC-REFINEMENTS, Batch 31): the same scan also
 * resolves the hold's companion flip (Keyframe.holdFlip) under
 * the story layer's resolution law — a hold key sets the flip
 * with the hold (its own holdFlip when authored, false when not,
 * false unconditionally for hold: null), a flip-only key updates
 * it alone. When the resolved flip is true, buildHeldPropEntry
 * mirrors the prop's local x BEFORE the facing mirror, so an
 * asymmetric prop (the watering-can's spout at local −x) pours
 * forward for a right-facing holder. Flip false (or no hold key
 * in effect) -> the Batch-26 transform exactly, so unflipped
 * frames stay byte-identical.
 *
 * Caption law (SPEC-RENDER + SPEC-DIALOGUE player law): when at
 * least one dialogue line is active at t, the caption shows the
 * active line with the LATEST start (ties: the later line in story
 * order) as `memberId: text`, in a rounded bar at the bottom of the
 * screen. The caption is screen-space: it is emitted AFTER the world
 * group closes, so the camera transform never touches it. No active
 * line -> no caption elements at all.
 *
 * Number law: every number passes through fmt() — the canonical
 * fixture law (canonicalJsonLaw): pin to 6 decimals
 * (round(v * 1e6) / 1e6), integers bare, otherwise the shortest
 * round-trip decimal. Attribute order is fixed exactly as written
 * in SPEC-RENDER. Elements are joined with '\n', there are no
 * trailing spaces, and the document ends with a single '\n'.
 */

import { buildHeldPropEntry, buildRenderList } from '../character/renderList';
import { isPropKind } from '../props/registry';
import type {
  AssembledCharacter,
  CharacterPartId,
} from '../character/types';
import type { PlacedPropPrimitive } from '../props/place';
import type {
  PlacedCharacter,
  PlacedProp,
  SceneShape,
} from '../scene/types';
import {
  RAIN_OPACITY,
  RAIN_STROKE,
  RAIN_STROKE_WIDTH,
  SNOW_FILL,
  SNOW_OPACITY,
  weatherElements,
} from '../scene/weather';
import type { WeatherElement } from '../scene/weather';
import { clampStoryTime, fadeAlphaAt, sampleStory } from '../story/sample';
import type { StoryFrame } from '../story/sample';
import type { DialogueLine, StorySpec } from '../story/types';

// ---------------------------------------------------------------------------
// Canonical number formatting
// ---------------------------------------------------------------------------

/**
 * Format one number by the canonical law: pin to 6 decimal places,
 * integers bare, otherwise the shortest round-trip decimal of the
 * pinned value (the same law the canonical JSON fixtures use, so an
 * SVG coordinate and its JSON twin spell identically). Non-finite
 * numbers are a hard error — a broken frame must fail loud, never
 * serialise 'NaN' into a fixture silently.
 */
export function fmt(value: number): string {
  if (!Number.isFinite(value)) {
    throw new Error(`renderFrameSvg: non-finite number ${String(value)}`);
  }
  const pinned = Math.round(value * 1e6) / 1e6;
  return String(pinned);
}

// ---------------------------------------------------------------------------
// XML escaping
// ---------------------------------------------------------------------------

/**
 * Escape text content for XML: & < > and " (SPEC-RENDER: text
 * content is XML-escaped). '&' must be replaced first — the later
 * replacements introduce '&' themselves.
 */
export function escapeXmlText(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// ---------------------------------------------------------------------------
// Element serialisers (attribute order fixed by SPEC-RENDER)
// ---------------------------------------------------------------------------

/** One background shape (rect or sun circle) from the assembled scene. */
function backgroundElement(shape: SceneShape): string {
  if (shape.kind === 'rect') {
    return (
      `<rect x="${fmt(shape.x)}" y="${fmt(shape.y)}" ` +
      `width="${fmt(shape.width)}" height="${fmt(shape.height)}" fill="${shape.fill}"/>`
    );
  }
  return (
    `<circle cx="${fmt(shape.cx)}" cy="${fmt(shape.cy)}" ` +
    `r="${fmt(shape.r)}" fill="${shape.fill}"/>`
  );
}

/** One placed prop primitive (stage-space rect / circle / poly). */
function propPrimitiveElement(primitive: PlacedPropPrimitive): string {
  switch (primitive.type) {
    case 'rect':
      return (
        `<rect x="${fmt(primitive.x)}" y="${fmt(primitive.y)}" ` +
        `width="${fmt(primitive.w)}" height="${fmt(primitive.h)}" fill="${primitive.color}"/>`
      );
    case 'circle':
      return (
        `<circle cx="${fmt(primitive.cx)}" cy="${fmt(primitive.cy)}" ` +
        `r="${fmt(primitive.r)}" fill="${primitive.color}"/>`
      );
    case 'poly': {
      const points = primitive.points
        .map(([x, y]) => `${fmt(x)},${fmt(y)}`)
        .join(' ');
      return `<polygon points="${points}" fill="${primitive.color}"/>`;
    }
  }
}

/**
 * The canonical character draw order (character/assemble): legs,
 * feet when the rig has them, torso, arms, hands, head. A placed
 * rig's outlines decide which feet exist; everything else is always
 * present in an assembled character.
 */
function placedDrawOrder(member: PlacedCharacter): CharacterPartId[] {
  const order: CharacterPartId[] = ['legLeft', 'legRight'];
  if (member.outlines.footLeft) order.push('footLeft');
  if (member.outlines.footRight) order.push('footRight');
  order.push('torso', 'armLeft', 'armRight', 'handLeft', 'handRight', 'head');
  return order;
}

/**
 * The member's resolved held prop state at time t (SPEC-HELD +
 * SPEC-REFINEMENTS): the value of the LATEST keyframe on the
 * member's track with key.t <= t that carries a `hold` — a prop
 * kind id, or undefined when no key up to t carries one, or when
 * the latest such key emptied the hand (hold: null) — together
 * with that hold's resolved flip. Hold is a STEP: it changes
 * exactly at a hold key's t and never blends. This is
 * story/sample's activeFaceAt scan applied to Keyframe.hold,
 * taken at the story's CLAMPED sample time — the same value the
 * model's sampled member state carries, resolved here because
 * the placed rig has no slot for it (unlike the face, the hold
 * has no character-spec slot for sampleStory to apply it into).
 *
 * The flip scan implements the story layer's resolution law
 * (story/interpolate resolveTrack) key for key: a key carrying
 * `hold` sets the flip state with the hold — its own `holdFlip`
 * when it carries one, false when it does not, and false
 * unconditionally when the hold is null (`hold none` clears
 * both); a key carrying `holdFlip` without `hold` updates the
 * flip state alone. The returned flip is meaningful only beside
 * a returned kind; beside an empty or never-authored hand it is
 * whatever the state resolved to (false when nothing ever set
 * it) and no entry is built from it.
 */
function activeHoldStateAt(
  story: StorySpec,
  memberId: string,
  t: number,
): { hold: string | undefined; flip: boolean } {
  const time = clampStoryTime(story, t);
  const track = story.tracks.find((candidate) => candidate.memberId === memberId);
  if (track === undefined) {
    return { hold: undefined, flip: false };
  }
  let active: string | null | undefined;
  let flip = false;
  for (const key of track.keys) {
    if (key.t > time) {
      continue;
    }
    if (key.hold !== undefined) {
      active = key.hold;
      flip = key.hold === null ? false : (key.holdFlip ?? false);
    } else if (key.holdFlip !== undefined) {
      flip = key.holdFlip;
    }
  }
  return { hold: active ?? undefined, flip };
}

/**
 * One cast member's parts as SVG paths, in render-list order. The
 * render list is built from the member's PLACED outlines (already
 * stage-space) paired with its resolved CharacterSpec — the paint
 * source scene assembly carries on the placed rig — so fills are
 * exactly buildRenderList's fills. Each part outline becomes one
 * closed path: M first point, L the rest, Z.
 *
 * `hold` is the member's resolved held prop kind at the frame's
 * time (see activeHoldStateAt), or undefined when the member holds
 * nothing: the entry 'held:<kind>' then sits immediately after
 * the handRight part and before the head, built from the same
 * placed rig, so its anchor is the member's stage-space
 * handAnchorR and its scale / mirror are the member's placement
 * values. `flip` is that hold's resolved flip (SPEC-REFINEMENTS):
 * when true the prop's local x is mirrored before the facing
 * mirror inside buildHeldPropEntry; when false the entry is the
 * Batch-26 transform exactly. A hold naming no registry kind
 * paints nothing (story validation rejects such stories; the
 * renderer stays total, as the Rust mirror's renderer does).
 */
function castElements(
  member: PlacedCharacter,
  hold: string | undefined,
  flip: boolean,
): string[] {
  const rig: AssembledCharacter = {
    name: member.character.name,
    outlines: member.outlines,
    joints: member.joints,
    groundY: member.groundY,
    height: member.bbox.maxY - member.bbox.minY,
    bbox: member.bbox,
    drawOrder: placedDrawOrder(member),
  };
  const held =
    hold !== undefined && isPropKind(hold)
      ? buildHeldPropEntry(rig, member.character, hold, flip)
      : undefined;
  const elements: string[] = [];
  let heldEmitted = false;
  for (const part of buildRenderList(rig, member.character)) {
    const d = part.outline
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${fmt(p.x)} ${fmt(p.y)}`)
      .join(' ');
    elements.push(`<path d="${d} Z" fill="${part.fill}"/>`);
    if (held !== undefined && part.partId === 'handRight') {
      for (const primitive of held.primitives) {
        elements.push(propPrimitiveElement(primitive));
      }
      heldEmitted = true;
    }
  }
  if (held !== undefined && !heldEmitted) {
    // A rig without a handRight part cannot occur (assembly
    // always assembles hands), but a held prop must never
    // silently vanish: fall back to the end of the member.
    for (const primitive of held.primitives) {
      elements.push(propPrimitiveElement(primitive));
    }
  }
  return elements;
}

/**
 * The caption elements for the frame's active dialogue, or [] when
 * no line is active. The shown line is the active line with the
 * latest start; ties go to the later line in story order (frame
 * dialogue is already in story order, so a >= scan keeps the last
 * of equals). Screen-space: emitted outside the world group.
 */
function captionElements(dialogue: DialogueLine[]): string[] {
  if (dialogue.length === 0) {
    return [];
  }
  let shown = dialogue[0];
  for (const line of dialogue) {
    if (line.start >= shown.start) {
      shown = line;
    }
  }
  const text = escapeXmlText(`${shown.memberId}: ${shown.text}`);
  return [
    '<rect x="90" y="1560" width="900" height="110" rx="24" fill="#000000" opacity="0.72"/>',
    `<text x="540" y="1630" font-size="44" fill="#FFFFFF" text-anchor="middle" font-family="sans-serif">${text}</text>`,
  ];
}

/**
 * One weather element (SPEC-WEATHER §1): a rain streak serialises
 * as a <line> with the fixed rain paint (stroke #FFFFFF,
 * stroke-width 3, opacity 0.35); a snow flake as a <circle> with
 * the fixed snow paint (fill #FFFFFF, opacity 0.85). Coordinates
 * pass through fmt() like every other number.
 */
function weatherElement(element: WeatherElement): string {
  if (element.kind === 'line') {
    return (
      `<line x1="${fmt(element.x1)}" y1="${fmt(element.y1)}" ` +
      `x2="${fmt(element.x2)}" y2="${fmt(element.y2)}" stroke="${RAIN_STROKE}" ` +
      `stroke-width="${fmt(RAIN_STROKE_WIDTH)}" opacity="${fmt(RAIN_OPACITY)}"/>`
    );
  }
  return (
    `<circle cx="${fmt(element.cx)}" cy="${fmt(element.cy)}" ` +
    `r="${fmt(element.r)}" fill="${SNOW_FILL}" opacity="${fmt(SNOW_OPACITY)}"/>`
  );
}

/**
 * The weather group for the frame: the elements of the frame's
 * weather kind at its intensity (SPEC-REFINEMENTS §1; absent =
 * normal) at the story's CLAMPED sample time (the same time
 * sampleStory clamped to, so the field matches the frame), in
 * field order. Screen-space: emitted after the world group,
 * before the fade overlay and the caption group. [] when the
 * active scene carries no weather.
 */
function weatherGroupElements(story: StorySpec, frame: StoryFrame, t: number): string[] {
  return weatherElements(frame.weather, clampStoryTime(story, t), frame.weatherIntensity).map(weatherElement);
}

/**
 * The fade-through-black overlay element for the frame, or []
 * when the overlay alpha is 0 (SPEC-WEATHER §2: the element is
 * omitted entirely at alpha 0 — never emitted with opacity="0").
 * The rect covers the whole stage in screen space: emitted after
 * the world group and the weather group, before the caption
 * group. Its opacity passes through fmt() like every other
 * number, so the SVG byte and the alpha's canonical JSON twin
 * spell identically.
 */
function fadeOverlayElements(story: StorySpec, t: number): string[] {
  const alpha = fadeAlphaAt(story, t);
  if (alpha === 0) {
    return [];
  }
  return [
    `<rect x="0" y="0" width="1080" height="1920" fill="#000000" opacity="${fmt(alpha)}"/>`,
  ];
}

// ---------------------------------------------------------------------------
// The renderer
// ---------------------------------------------------------------------------

/**
 * Render one frame of a story at time t as a complete SVG document
 * string (see the module header for the composition and laws).
 * t is clamped by sampleStory into [0, duration]. Deterministic:
 * the same (story, t) always yields the same bytes.
 */
export function renderFrameSvg(story: StorySpec, t: number): string {
  const frame = sampleStory(story, t);
  const cam = frame.camera;

  const propsById = new Map<string, PlacedProp>();
  for (const prop of [...frame.backProps, ...frame.frontProps]) {
    propsById.set(prop.id, prop);
  }
  const castById = new Map<string, PlacedCharacter>();
  for (const member of frame.cast) {
    castById.set(member.id, member);
  }

  const world: string[] = [];
  for (const entry of frame.drawOrder) {
    if (entry === 'background') {
      for (const shape of frame.background) {
        world.push(backgroundElement(shape));
      }
    } else if (entry.startsWith('prop:')) {
      const prop = propsById.get(entry.slice('prop:'.length));
      if (prop === undefined) {
        throw new Error(
          `renderFrameSvg: drawOrder names unknown prop '${entry}' in scene '${frame.name}'`,
        );
      }
      for (const primitive of prop.primitives) {
        world.push(propPrimitiveElement(primitive));
      }
    } else {
      const member = castById.get(entry);
      if (member === undefined) {
        throw new Error(
          `renderFrameSvg: drawOrder names unknown cast member '${entry}' in scene '${frame.name}'`,
        );
      }
      const holdState = activeHoldStateAt(story, member.id, t);
      world.push(...castElements(member, holdState.hold, holdState.flip));
    }
  }

  const lines: string[] = [
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 1920" width="1080" height="1920">',
    `<g transform="translate(540 960) scale(${fmt(cam.zoom)}) translate(-${fmt(cam.x)} -${fmt(cam.y)})">`,
    ...world,
    '</g>',
    // Screen-space paint order (SPEC-WEATHER): the weather group
    // (§1) paints here, immediately after the world group; then
    // the fade overlay (§2); then the caption group — captions
    // stay on top of both weather and black.
    ...weatherGroupElements(story, frame, t),
    ...fadeOverlayElements(story, t),
    ...captionElements(frame.dialogue),
    '</svg>',
  ];
  return lines.join('\n') + '\n';
}

/** Descriptive alias for renderFrameSvg. */
export const renderSvg = renderFrameSvg;
