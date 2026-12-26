// Built-in exercise demos for the guided rehab player — flat-illustration
// figures (no stick person), animated in-SVG, no video, no network. Keys match
// REHAB_EXERCISES ids. Static data only: this module builds SVG strings with a
// tiny forward-kinematics rig at import time; nothing computes at play time.
//
// Art system: 200×120 viewBox, ground y≈104, dark-bg grayscale "clothed
// figure" palette — skin off-white, top mid-grey, leggings dark grey, hair
// mid-grey, shoes light. Far-side limbs are shaded darker for depth. The
// figure is a jointed rig: every part is a tapered filled capsule hanging
// from its joint; poses are per-joint angles (degrees, clockwise, 0 = aligned
// with the parent's downward axis), so all eight demos share one anatomy.
//
// Motion:
//   movements — SMIL animateTransform on the joints between pose A (start)
//               and pose B (contraction), pausing at B. Static attributes
//               hold pose B, so stripping <animate*> (reduced motion, done by
//               the player) freezes at the working position. The bridge loop
//               runs on the same 4s tempo as the rep counter.
//   holds     — a CSS wrapper (.rd-hang/.rd-pulse/.rd-rock/.rd-shift) around
//               the figure or one limb; wrappers carry no transform attribute
//               so CSS animation composes safely with the rig.
//   action    — .rd-action motion trails / emphasis ticks, gently pulsing.

// ── Palette (dark background) ────────────────────────────────────────────────
// Written as CSS custom properties with the KILOS greys as fallbacks, so the
// SAME rig can wear a different palette elsewhere without a second copy of the
// art: HOTMUM sets --fig-* on its player and gets plum-and-magenta figures
// (src/hotmum/demos.js). Nothing changes here — unset vars fall back to the
// exact greys these demos have always drawn with.
const V = (name, fallback) => `var(--fig-${name}, ${fallback})`;
const SKIN = V('skin', '#f1eee8');
const SKIN_FAR = V('skin-far', '#b9b5ae');
const TOP = V('top', '#9c9c9c');
const TOP_FAR = V('top-far', '#6e6e6e');
const LEGS = V('legs', '#5f5f5f');
const LEGS_FAR = V('legs-far', '#494949');
const HAIR = V('hair', '#7d7d7d');
const SHOE = V('shoe', '#d6d3ce');
const SHOE_FAR = V('shoe-far', '#a39f99');
// Cut-out separation: every part carries a thin dark outline so overlapping
// parts read as distinct shapes (head vs torso vs limbs) on the dark bg.
const SEP = `stroke="${V('sep', '#191919')}" stroke-width="1.4"`;

// ── Rig geometry ─────────────────────────────────────────────────────────────
export const L = {
  torso: 31,
  uarm: 14,
  farm: 16,
  thigh: 19,
  shin: 17,
  foot: 9,
};

// Tapered capsule from the joint (radius r1) to the far end (r2), hanging +y.
export const taper = (len, r1, r2, fill) =>
  `<path d="M ${-r1} 0 A ${r1} ${r1} 0 0 1 ${r1} 0 L ${r2} ${len} A ${r2} ${r2} 0 0 1 ${-r2} ${len} Z" fill="${fill}" ${SEP}/>`;

// Joint: translate to the attachment point, rotate, optionally animate the
// rotation between pose A and B (static attribute holds B).
export function joint(x, y, rot, inner, anim) {
  const a = anim
    ? `<animateTransform attributeName="transform" type="rotate" values="${anim.a};${anim.b};${anim.b};${anim.a};${anim.a}" keyTimes="${anim.kt || '0;.25;.65;.85;1'}" ${anim.ks || 'keySplines=".42 0 .2 1;0 0 1 1;.42 0 .2 1;0 0 1 1" calcMode="spline"'} dur="${anim.dur || '4.5s'}" repeatCount="indefinite"/>`
    : '';
  return `<g transform="translate(${x} ${y})"><g transform="rotate(${rot})">${a}${inner}</g></g>`;
}

// arm/leg chains — `far` swaps in the shaded palette. Arms get a short shirt
// sleeve over the shoulder (separates arm from torso); legs wear shorts to the
// knee with skin shins (separates thigh from shin). `hand` appends a plate
// ring (RDL). Angles: sh/el, hip/knee/ankle; anims target sh (arms) / hip.
export function arm(x, y, sh, el, far, opts = {}) {
  const skin = far ? SKIN_FAR : SKIN;
  const forearm = taper(L.farm, 3.8, 3, skin) + (opts.hand ? opts.hand : '');
  return joint(
    x,
    y,
    sh,
    taper(L.uarm, 4.6, 4, skin) +
      taper(8, 5.3, 4.5, far ? TOP_FAR : TOP) +
      joint(0, L.uarm, el, forearm, opts.elAnim),
    opts.anim,
  );
}
export function leg(x, y, hip, knee, ankle, far, opts = {}) {
  const shortsFill = far ? LEGS_FAR : LEGS;
  const skin = far ? SKIN_FAR : SKIN;
  const shoeFill = far ? SHOE_FAR : SHOE;
  const foot = taper(L.foot, 3.4, 2.8, shoeFill);
  return joint(
    x,
    y,
    hip,
    taper(L.thigh, 6.2, 5.2, shortsFill) +
      joint(
        0,
        L.thigh,
        knee,
        taper(L.shin, 4.6, 3.4, skin) + joint(0, L.shin, ankle, foot),
        opts.kneeAnim,
      ),
    opts.anim,
  );
}

// 3/4-style head, attached at the torso's shoulder end: full hair mass with
// the face as an offset patch toward the front (-x) and chin (-y local).
export const headPart = (rot = 0) =>
  joint(
    0,
    L.torso,
    rot,
    `<rect x="-2.8" y="1" width="5.6" height="5" rx="2" fill="${SKIN}"/>` +
      `<circle cy="9.5" r="7.4" fill="${HAIR}" ${SEP}/>` +
      `<circle cx="-2.1" cy="7.9" r="5.7" fill="${SKIN}"/>`,
  );

// A whole figure. Pose: {root:{x,y,rot,scale}, torso, head, armF, armN,
// legF, legN, wrap?, torsoAnim?, rootAnim?}. Legs may be null (drawn
// separately, e.g. inside a CSS wrapper). Render order gives depth:
// far leg → torso(far arm, head, near arm) → near leg.
export function figure(p) {
  const s = p.root.scale || 1;
  const rootAnim = p.rootAnim
    ? `<animateTransform attributeName="transform" type="translate" values="${p.rootAnim.a};${p.rootAnim.b};${p.rootAnim.b};${p.rootAnim.a};${p.rootAnim.a}" keyTimes="${p.rootAnim.kt || '0;.25;.65;.85;1'}" ${p.rootAnim.ks || 'keySplines=".42 0 .2 1;0 0 1 1;.42 0 .2 1;0 0 1 1" calcMode="spline"'} dur="${p.rootAnim.dur || '4.5s'}" repeatCount="indefinite"/>`
    : '';
  const torsoInner =
    arm(...p.armF.at, p.armF.sh, p.armF.el, true, p.armF) +
    taper(L.torso, 7.4, 8.2, TOP) +
    `<circle r="7.6" fill="${LEGS}"/>` +
    headPart(p.head || 0) +
    arm(...p.armN.at, p.armN.sh, p.armN.el, false, p.armN);
  const ordered =
    (p.legF
      ? leg(0, 0, p.legF.hip, p.legF.knee, p.legF.ankle, true, p.legF)
      : '') +
    joint(0, 0, p.torso, torsoInner, p.torsoAnim) +
    (p.legN
      ? leg(0, 0, p.legN.hip, p.legN.knee, p.legN.ankle, false, p.legN)
      : '');
  const core = `<g transform="translate(${p.root.x} ${p.root.y}) rotate(${p.root.rot || 0})${s !== 1 ? ` scale(${s})` : ''}">${ordered}</g>`;
  const inner = rootAnim
    ? `<g transform="translate(0 0)">${rootAnim}${core}</g>`
    : core;
  return p.wrap
    ? `<g class="${p.wrap}"${p.wrapStyle ? ` style="${p.wrapStyle}"` : ''}>${inner}</g>`
    : inner;
}

// Shoulder attachment (in torso-local coords, near the torso's shoulder end).
export const SH = [0, L.torso - 3];

// ── Scene bits ───────────────────────────────────────────────────────────────
export const PROP =
  'stroke="currentColor" stroke-width="3" stroke-linecap="round" fill="none" opacity=".22"';
export const GROUND = `<line x1="16" y1="104" x2="184" y2="104" ${PROP}/>`;
export const shadow = (cx, rx) =>
  `<ellipse cx="${cx}" cy="107" rx="${rx}" ry="3" fill="currentColor" opacity=".1"/>`;
// Action lines instead of literal arrows: `swoosh` = a curved motion trail
// (quadratic path), `tick` = a short emphasis stroke at a working/stretch
// site. Grouped under .rd-action (gentle pulse via CSS).
export const swoosh = (d, w = 3) =>
  `<path d="${d}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" fill="none"/>`;
export const tick = (x1, y1, x2, y2, w = 3) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="${w}" stroke-linecap="round"/>`;
export const action = (inner) => `<g class="rd-action">${inner}</g>`;
export const svg = (inner) =>
  `<svg viewBox="0 0 200 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${inner}</svg>`;

// Bridge timing (matches the 4s rep tempo: lift 1s, squeeze 2s, lower 1s).
export const T4 = {
  kt: '0;.25;.75;1',
  ks: 'keySplines=".42 0 .2 1;0 0 1 1;.42 0 .2 1" calcMode="spline"',
  dur: '4s',
};

// ── The demos ────────────────────────────────────────────────────────────────
export const REHAB_DEMOS = {
  'dead-hang': svg(
    `<line x1="46" y1="13" x2="154" y2="13" ${PROP} stroke-width="4"/>` +
      shadow(100, 20) +
      figure({
        wrap: 'rd-hang',
        root: { x: 101, y: 61, rot: 0, scale: 0.8 },
        torso: 180,
        head: 2,
        armF: { at: [-2.5, 27], sh: 8, el: -4 },
        armN: { at: [2.5, 27], sh: -8, el: 4 },
        legF: { hip: 4, knee: 3, ankle: 25, far: true },
        legN: { hip: -4, knee: -3, ankle: -25 },
      }) +
      action(
        tick(87, 50, 86, 62) +
          tick(80, 56, 79, 65, 2.6) +
          tick(115, 50, 116, 62) +
          tick(122, 56, 123, 65, 2.6),
      ),
  ),

  'cat-camel': svg(
    GROUND +
      shadow(98, 54) +
      figure({
        root: { x: 121, y: 71, rot: 0 },
        // Rigid-capsule rig can't literally bend the spine — the round/arch
        // reads from the torso rocking around the hips (static = rounded,
        // the exhale end of the cycle) plus the tucked head. 6s = one breath.
        torso: 87,
        torsoAnim: { a: 92, b: 87, kt: '0;.42;.5;.92;1', dur: '6s' },
        head: -26,
        armF: { at: SH, sh: -90, el: 2 },
        armN: { at: SH, sh: -86, el: 2 },
        legF: { hip: 8, knee: -8, ankle: 78, far: true },
        legN: { hip: -4, knee: -2, ankle: 82 },
      }) +
      action(
        swoosh('M 96 42 Q 101 33 96 25') +
          tick(91, 30, 96, 25) +
          tick(102, 31, 96, 25),
      ),
  ),

  't-spine-reach': svg(
    GROUND +
      shadow(98, 54) +
      figure({
        root: { x: 121, y: 71, rot: 0 },
        torso: 90,
        head: -6,
        armF: { at: SH, sh: -90, el: 2 },
        // near arm sweeps from planted to the ceiling — the reach; the rig
        // can't turn the chest, so the arm arc + gaze line carry the motion
        armN: {
          at: SH,
          sh: 100,
          el: 2,
          anim: { a: -86, b: 100, dur: '5s', kt: '0;.4;.6;.9;1' },
        },
        legF: { hip: 8, knee: -8, ankle: 78, far: true },
        legN: { hip: -4, knee: -2, ankle: 82 },
      }) +
      action(swoosh('M 58 68 Q 44 28 88 14') + tick(80, 14, 88, 14)),
  ),

  'mcgill-curlup': svg(
    GROUND +
      shadow(104, 55) +
      figure({
        root: { x: 112, y: 94, rot: 0, scale: 0.95 },
        torso: 101,
        torsoAnim: { a: 90, b: 101 },
        head: -8,
        armF: { at: SH, sh: -155, el: -10 },
        armN: { at: [0, L.torso - 6], sh: -158, el: -12 },
        legF: { hip: -122, knee: 89, ankle: -45, far: true },
        legN: { hip: -90, knee: -2, ankle: -80 },
      }) +
      action(
        swoosh('M 30 92 Q 23 80 30 70') + swoosh('M 40 87 Q 35 78 40 70', 2.6),
      ),
  ),

  'side-plank': svg(
    GROUND +
      shadow(100, 58) +
      figure({
        wrap: 'rd-pulse',
        wrapStyle: 'transform-origin:78% 92%',
        root: { x: 102, y: 86, rot: 0 },
        torso: 100,
        head: -6,
        armF: { at: SH, sh: -95, el: 84 },
        armN: { at: [0, L.torso - 7], sh: -55, el: -20 },
        legF: { hip: -70, knee: 0, ankle: -22, far: true },
        legN: { hip: -74, knee: 0, ankle: -24 },
      }) +
      action(tick(101, 73, 102, 62) + tick(109, 71, 111, 61, 2.6)),
  ),

  'glute-kickback': svg(
    GROUND +
      shadow(98, 54) +
      figure({
        root: { x: 121, y: 71, rot: 0 },
        torso: 92,
        head: -12,
        armF: { at: SH, sh: -90, el: 2 },
        armN: { at: SH, sh: -86, el: 2 },
        legF: { hip: 8, knee: -8, ankle: 78, far: true },
        legN: {
          hip: -97,
          knee: -4,
          ankle: 12,
          anim: { a: -20, b: -97 },
          kneeAnim: { a: 66, b: -4 },
        },
      }) +
      action(
        swoosh('M 170 58 Q 180 56 188 58') +
          swoosh('M 168 66 Q 177 65 184 66', 2.6),
      ),
  ),

  'bird-dog': svg(
    GROUND +
      shadow(98, 54) +
      figure({
        root: { x: 121, y: 71, rot: 0 },
        torso: 92,
        head: -12,
        armF: { at: SH, sh: -90, el: 2 },
        armN: {
          at: [0, L.torso - 8],
          sh: 8,
          el: 2,
          anim: { a: -92, b: 8 },
        },
        legF: { hip: 8, knee: -8, ankle: 78, far: true },
        legN: {
          hip: -97,
          knee: -4,
          ankle: 12,
          anim: { a: -20, b: -97 },
          kneeAnim: { a: 66, b: -4 },
        },
      }) +
      action(
        swoosh('M 32 56 Q 22 54 14 56') +
          swoosh('M 34 64 Q 25 63 18 64', 2.6) +
          swoosh('M 170 58 Q 180 56 188 58') +
          swoosh('M 168 66 Q 177 65 184 66', 2.6),
      ),
  ),

  'glute-bridge': svg(
    GROUND +
      shadow(95, 52) +
      figure({
        root: { x: 105, y: 83, rot: 0 },
        rootAnim: { a: '2 14', b: '0 0', ...T4 },
        torso: 76,
        torsoAnim: { a: 90, b: 76, ...T4 },
        head: 6,
        armF: { at: SH, sh: -166, el: 10 },
        armN: { at: [0, L.torso - 6], sh: -162, el: 12 },
        legF: {
          hip: -110,
          knee: 98,
          ankle: -78,
          far: true,
          anim: { a: -136, b: -110, ...T4 },
          kneeAnim: { a: 124, b: 98, ...T4 },
        },
        legN: {
          hip: -113,
          knee: 100,
          ankle: -80,
          anim: { a: -139, b: -113, ...T4 },
          kneeAnim: { a: 126, b: 100, ...T4 },
        },
      }) +
      action(
        swoosh('M 92 60 Q 104 52 116 60') +
          swoosh('M 96 68 Q 105 62 114 68', 2.6),
      ),
  ),

  'single-leg-bridge': svg(
    GROUND +
      shadow(95, 52) +
      figure({
        root: { x: 105, y: 83, rot: 0 },
        rootAnim: { a: '2 14', b: '0 0', ...T4 },
        torso: 76,
        torsoAnim: { a: 90, b: 76, ...T4 },
        head: 6,
        armF: { at: SH, sh: -166, el: 10 },
        armN: { at: [0, L.torso - 6], sh: -162, el: 12 },
        legF: {
          hip: -110,
          knee: 98,
          ankle: -78,
          far: true,
          anim: { a: -136, b: -110, ...T4 },
          kneeAnim: { a: 124, b: 98, ...T4 },
        },
        // near leg extended straight, riding the pelvis as the hips lift
        legN: { hip: -100, knee: 0, ankle: -80 },
      }) +
      action(
        swoosh('M 92 58 Q 104 50 116 58') +
          swoosh('M 96 66 Q 105 60 114 66', 2.6),
      ),
  ),

  rdl: svg(
    GROUND +
      shadow(95, 40) +
      figure({
        root: { x: 107, y: 69, rot: 0 },
        rootAnim: { a: '-6 -2', b: '0 0', kt: '0;.3;.6;.9;1', dur: '4s' },
        torso: 103,
        torsoAnim: { a: 176, b: 103, kt: '0;.3;.6;.9;1', dur: '4s' },
        head: -4,
        armF: {
          at: SH,
          sh: -101,
          el: 2,
          anim: { a: -174, b: -101, kt: '0;.3;.6;.9;1', dur: '4s' },
        },
        armN: {
          at: [0, L.torso - 5],
          sh: -105,
          el: 2,
          anim: { a: -178, b: -105, kt: '0;.3;.6;.9;1', dur: '4s' },
          hand: `<circle cy="${L.farm + 2}" r="8" fill="none" stroke="${SHOE}" stroke-width="5"/>`,
        },
        legF: { hip: 10, knee: -4, ankle: 84, far: true },
        legN: { hip: 14, knee: -8, ankle: 86 },
      }) +
      action(
        swoosh('M 92 30 Q 108 32 116 44') +
          swoosh('M 100 38 Q 110 40 114 48', 2.6),
      ),
  ),

  // Raised leg lives in its own CSS-rocked wrapper (no transform attribute on
  // the wrapper, so the animation composes with the rig).
  'hamstring-stretch': svg(
    GROUND +
      shadow(100, 55) +
      figure({
        root: { x: 104, y: 95, rot: 0, scale: 0.95 },
        torso: 90,
        head: 4,
        armF: { at: SH, sh: -120, el: -24 },
        armN: { at: [0, L.torso - 6], sh: -124, el: -28 },
        legF: { hip: -90, knee: -2, ankle: -82, far: true },
        legN: null,
      }) +
      `<g class="rd-rock" style="transform-box:fill-box;transform-origin:0% 100%">${leg(
        104,
        94,
        174,
        -6,
        -80,
        false,
      )}</g>` +
      action(tick(116, 78, 123, 76) + tick(114, 86, 121, 84, 2.6)),
  ),

  'hip-flexor-stretch': svg(
    GROUND +
      shadow(100, 48) +
      figure({
        root: { x: 100, y: 73, rot: 0 },
        torso: 179,
        head: 2,
        armF: { at: SH, sh: -140, el: -22 },
        armN: { at: [0, L.torso - 5], sh: -146, el: -24 },
        legF: { hip: -33, knee: -55, ankle: -80, far: true },
        legN: { hip: 76, knee: -62, ankle: 74 },
      }) +
      action(tick(94, 84, 87, 86) + tick(96, 91, 89, 93, 2.6)),
  ),
};

// ── Density 40 program demos (fallback until Gemini art lands) ───────────────
// One representative pose per exercise on the shared rig; the player swaps in
// public/rehab/<id>-a.webp art automatically when it exists.
export const DB = (x, y) =>
  `<rect x="${x - 7}" y="${y - 3.5}" width="14" height="7" rx="2.5" fill="${V('iron', '#3f3f3f')}" ${SEP}/>`;
export const CABLE = (x1, y1, x2, y2) =>
  `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" ${PROP}/>`;
export const BOX = (x, y, w, h) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3" fill="${V('prop', '#2e2e2e')}" ${SEP}/>`;
export const PLATE = (x, y) =>
  `<circle cx="${x}" cy="${y}" r="9" fill="none" stroke="${V('iron', '#3f3f3f')}" stroke-width="5"/>`;

export const standing = (over = {}) => ({
  root: { x: 100, y: 68, rot: 0, ...(over.root || {}) },
  torso: over.torso ?? 180,
  head: over.head ?? 2,
  armF: over.armF || { at: [-2.5, 27], sh: 178, el: 0 },
  armN: over.armN || { at: [2.5, 27], sh: -178, el: 0 },
  legF: over.legF || { hip: 4, knee: 2, ankle: 86, far: true },
  legN: over.legN || { hip: -4, knee: -2, ankle: -86 },
});

export const PROGRAM_DEMOS = {
  'pull-up': svg(
    `<line x1="46" y1="13" x2="154" y2="13" ${PROP} stroke-width="4"/>` +
      shadow(100, 20) +
      figure({
        root: { x: 100, y: 58, rot: 0, scale: 0.8 },
        torso: 180,
        head: 2,
        armF: { at: [-3, 27], sh: 7, el: -10 },
        armN: { at: [3, 27], sh: -7, el: 10 },
        legF: { hip: 5, knee: 18, ankle: 40, far: true },
        legN: { hip: -5, knee: -18, ankle: -40 },
      }),
  ),
  'cable-row-1arm': svg(
    GROUND +
      shadow(106, 44) +
      CABLE(20, 98, 84, 82) +
      figure({
        root: { x: 112, y: 68, rot: 0 },
        torso: 152,
        head: 8,
        armN: { at: [2.5, 26], sh: -38, el: -58 },
        armF: { at: [-2.5, 26], sh: 168, el: -20 },
        legF: { hip: 24, knee: 10, ankle: 62, far: true },
        legN: { hip: -24, knee: 8, ankle: -74 },
      }),
  ),
  'db-lateral-raise': svg(
    GROUND +
      shadow(100, 46) +
      figure(
        standing({
          armF: { at: [-2.5, 27], sh: 86, el: 0 },
          armN: { at: [2.5, 27], sh: -86, el: 0 },
        }),
      ) +
      DB(64, 44) +
      DB(136, 44),
  ),
  'rope-pushdown': svg(
    GROUND +
      shadow(100, 44) +
      CABLE(103, 4, 101, 56) +
      figure(
        standing({
          torso: 177,
          armF: { at: [-7, 26], sh: 158, el: -18 },
          armN: { at: [7, 26], sh: -158, el: 18 },
        }),
      ) +
      `<line x1="101" y1="56" x2="93" y2="68" ${PROP}/>` +
      `<line x1="101" y1="56" x2="111" y2="68" ${PROP}/>`,
  ),
  'hammer-curl': svg(
    GROUND +
      shadow(100, 44) +
      figure(
        standing({
          armF: { at: [-7, 26], sh: 168, el: 128 },
          armN: { at: [7, 26], sh: -168, el: -128 },
        }),
      ) +
      DB(79, 42) +
      DB(121, 42),
  ),
  'suitcase-carry': svg(
    GROUND +
      shadow(100, 46) +
      figure(
        standing({
          armN: { at: [3, 27], sh: -174, el: 0 },
          armF: { at: [-3, 27], sh: 162, el: -10 },
        }),
      ) +
      DB(119, 97),
  ),
  'front-squat': svg(
    GROUND +
      shadow(100, 48) +
      figure({
        root: { x: 100, y: 82, rot: 0 },
        torso: 174,
        head: 3,
        armF: { at: [-3, 27], sh: -88, el: 125 },
        armN: { at: [3, 27], sh: -84, el: 120 },
        legF: { hip: -50, knee: 112, ankle: 30, far: true },
        legN: { hip: -58, knee: 120, ankle: 34 },
      }) +
      `<line x1="64" y1="50" x2="136" y2="50" ${PROP} stroke-width="4"/>` +
      PLATE(64, 50) +
      PLATE(136, 50),
  ),
  'rfe-split-squat': svg(
    GROUND +
      shadow(92, 46) +
      BOX(122, 84, 32, 20) +
      figure({
        root: { x: 94, y: 72, rot: 0 },
        torso: 176,
        head: 2,
        armF: { at: [-3, 27], sh: 176, el: 0 },
        armN: { at: [3, 27], sh: -176, el: 0 },
        legN: { hip: -38, knee: 82, ankle: 40 },
        legF: { hip: 34, knee: -102, ankle: 96, far: true },
      }) +
      DB(78, 96) +
      DB(102, 97),
  ),
  'face-pull': svg(
    GROUND +
      shadow(102, 44) +
      CABLE(14, 42, 62, 48) +
      `<line x1="62" y1="48" x2="74" y2="42" ${PROP}/>` +
      `<line x1="62" y1="48" x2="74" y2="54" ${PROP}/>` +
      figure(
        standing({
          root: { x: 104, y: 68 },
          armF: { at: [-3, 26], sh: -96, el: -32 },
          armN: { at: [3, 26], sh: -86, el: 34 },
        }),
      ),
  ),
  'wrist-curl': svg(
    GROUND +
      shadow(98, 44) +
      figure({
        root: { x: 100, y: 82, rot: 0 },
        torso: 168,
        head: 4,
        armF: { at: [-3, 26], sh: 152, el: -95 },
        armN: { at: [3, 26], sh: -155, el: 95 },
        legF: { hip: -40, knee: 96, ankle: 54, far: true },
        legN: { hip: 34, knee: 58, ankle: -80 },
      }) +
      DB(74, 63),
  ),
  'floor-press': svg(
    GROUND +
      shadow(96, 52) +
      figure({
        root: { x: 108, y: 96, rot: 0 },
        torso: 90,
        head: 4,
        armF: { at: [-2.5, 27], sh: 92, el: 0 },
        armN: { at: [2.5, 27], sh: 88, el: 0 },
        legF: { hip: -108, knee: 96, ankle: -78, far: true },
        legN: { hip: -112, knee: 100, ankle: -80 },
      }) +
      `<line x1="46" y1="62" x2="108" y2="62" ${PROP} stroke-width="4"/>` +
      PLATE(48, 62),
  ),
  'lat-pulldown': svg(
    GROUND +
      shadow(100, 46) +
      CABLE(100, 4, 100, 22) +
      `<line x1="72" y1="22" x2="128" y2="22" ${PROP} stroke-width="4"/>` +
      figure({
        root: { x: 100, y: 82, rot: 0 },
        torso: 178,
        head: 2,
        armF: { at: [-2.5, 27], sh: 12, el: -14 },
        armN: { at: [2.5, 27], sh: -12, el: 14 },
        legF: { hip: -40, knee: 96, ankle: 54, far: true },
        legN: { hip: 34, knee: 58, ankle: -80 },
      }),
  ),
  // Benchmark movements. Step-up: near leg planted on the box, torso tall,
  // rear leg trailing — the pose deliberately shows the upright torso, since a
  // forward lean is the one thing that turns this into a flexion movement.
  'box-step-up': svg(
    GROUND +
      shadow(88, 40) +
      BOX(112, 84, 36, 20) +
      figure({
        root: { x: 96, y: 62, rot: 0 },
        torso: 178,
        head: 2,
        armF: { at: [-3, 27], sh: 176, el: 0 },
        armN: { at: [3, 27], sh: -176, el: 0 },
        legF: { hip: 18, knee: -14, ankle: 80, far: true },
        legN: { hip: -44, knee: 74, ankle: 42 },
      }) +
      DB(76, 92) +
      DB(116, 92) +
      action(swoosh('M 86 58 Q 92 46 98 40', 2.6)),
  ),
  // Box squat: at the bottom, backside touching the box, torso TALL. The pose
  // deliberately shows the upright chest and the neutral low back — a tucked
  // pelvis is the one thing this movement exists to prevent.
  'box-squat': svg(
    GROUND +
      shadow(100, 44) +
      BOX(112, 84, 34, 20) +
      figure({
        root: { x: 100, y: 66, rot: 0 },
        torso: 168,
        head: 6,
        armF: { at: [-3, 27], sh: -118, el: -8 },
        armN: { at: [3, 27], sh: -124, el: -4 },
        legF: { hip: -74, knee: 96, ankle: 62, far: true },
        legN: { hip: -70, knee: 92, ankle: 60 },
      }) +
      action(tick(120, 80, 132, 80, 2.6)),
  ),
  'push-up': svg(
    GROUND +
      shadow(100, 48) +
      figure({
        root: { x: 118, y: 84, rot: 0 },
        torso: 100,
        head: -6,
        armF: { at: [-2.5, 27], sh: -100, el: 2 },
        armN: { at: [2.5, 27], sh: -92, el: -2 },
        legF: { hip: -80, knee: 0, ankle: -86, far: true },
        legN: { hip: -84, knee: 0, ankle: -88 },
      }),
  ),
  'elevated-pushup': svg(
    GROUND +
      shadow(92, 50) +
      BOX(138, 84, 30, 18) +
      figure({
        root: { x: 114, y: 76, rot: 0 },
        torso: 102,
        head: -6,
        armF: { at: [-2.5, 27], sh: -106, el: 2 },
        armN: { at: [2.5, 27], sh: -98, el: -2 },
        legF: { hip: -68, knee: 0, ankle: -78, far: true },
        legN: { hip: -72, knee: 0, ankle: -80 },
      }),
  ),
  'band-fly': svg(
    GROUND +
      shadow(100, 44) +
      CABLE(100, 103, 74, 78) +
      CABLE(100, 103, 80, 74) +
      figure(
        standing({
          armF: { at: [-3, 27], sh: -132, el: -18 },
          armN: { at: [3, 27], sh: -138, el: -14 },
        }),
      ),
  ),
  'overhead-triceps': svg(
    GROUND +
      shadow(100, 44) +
      CABLE(156, 100, 106, 26) +
      figure(
        standing({
          armF: { at: [-3, 27], sh: -6, el: -58 },
          armN: { at: [3, 27], sh: 6, el: 58 },
        }),
      ),
  ),
  'farmer-carry': svg(
    GROUND +
      shadow(100, 48) +
      figure(
        standing({
          armF: { at: [-3, 27], sh: 176, el: 0 },
          armN: { at: [3, 27], sh: -176, el: 0 },
        }),
      ) +
      DB(83, 97) +
      DB(117, 97),
  ),
};
PROGRAM_DEMOS['band-lateral-raise'] = svg(
  GROUND +
    shadow(100, 46) +
    CABLE(100, 103, 68, 46) +
    CABLE(100, 103, 132, 46) +
    figure(
      standing({
        armF: { at: [-2.5, 27], sh: 86, el: 0 },
        armN: { at: [2.5, 27], sh: -86, el: 0 },
      }),
    ),
);
// Power Primer figures — standing rig lives below REHAB_DEMOS, so these
// attach here. Ballistic moves: motion comes from root bounce + action marks.
REHAB_DEMOS['pogo-hop'] = svg(
  GROUND +
    shadow(100, 34) +
    figure({
      ...standing({
        head: 4,
        armF: { at: [-2.5, 27], sh: 165, el: -30 },
        armN: { at: [2.5, 27], sh: -165, el: 30 },
        legF: { hip: 3, knee: 3, ankle: 62, far: true },
        legN: { hip: -3, knee: -3, ankle: -62 },
      }),
      rootAnim: { a: '0 0', b: '0 -9', dur: '0.9s', kt: '0;.35;.5;.85;1' },
    }) +
    action(
      tick(78, 100, 84, 96, 2.6) +
        tick(122, 100, 116, 96, 2.6) +
        swoosh('M 70 84 Q 66 74 70 64', 2.6) +
        swoosh('M 130 84 Q 134 74 130 64', 2.6),
    ),
);
REHAB_DEMOS['broad-jump'] = svg(
  GROUND +
    shadow(96, 44) +
    figure(
      standing({
        root: { x: 106, y: 74 },
        torso: 160,
        head: -2,
        armF: { at: [-2.5, 27], sh: 205, el: -12 },
        armN: { at: [2.5, 27], sh: -150, el: 12 },
        legF: { hip: -32, knee: 48, ankle: 72, far: true },
        legN: { hip: -38, knee: 52, ankle: -78 },
      }),
    ) +
    action(swoosh('M 78 58 Q 48 32 26 42') + tick(32, 36, 26, 42)),
);
REHAB_DEMOS['power-pushup'] = svg(
  GROUND +
    shadow(104, 56) +
    figure({
      root: { x: 130, y: 82 },
      torso: 92,
      head: -10,
      armF: { at: SH, sh: -90, el: 2 },
      armN: { at: SH, sh: -86, el: 2 },
      legF: { hip: -93, knee: -2, ankle: 96, far: true },
      legN: { hip: -97, knee: -4, ankle: 92 },
      rootAnim: { a: '0 0', b: '0 -7', dur: '1.1s', kt: '0;.3;.5;.85;1' },
    }) +
    action(
      swoosh('M 88 66 Q 84 54 88 44', 2.6) +
        swoosh('M 104 64 Q 100 52 104 42', 2.6),
    ),
);

// ── Lower Back & Hips (Movementgems) ────────────────────────────────────────
// The twelve movements of the daily program. Same rig, same 200×120 frame.
// Most of these are ONE long set, so the figure holds the working position and
// the motion is a small loop (a lift, a fall, a walk) rather than a full rep.
// Side-lying and seated poses sit at y≈92–96 with the ground line at 104 —
// the established convention for floor work on this rig (see hamstring-stretch).
// Own stroke rather than `${PROP} stroke-width="4"`: a repeated attribute is
// dropped by the HTML parser, so that older pattern silently keeps PROP's 3.
const WALL = (x) =>
  `<line x1="${x}" y1="10" x2="${x}" y2="104" stroke="currentColor" stroke-width="4" stroke-linecap="round" fill="none" opacity=".22"/>`;

// Seated on the floor, knees bent, feet wide — one foot lifts as the hip
// rotates in. The lift reads as the near shin swinging back and up.
REHAB_DEMOS['hip-internal-rotation'] = svg(
  GROUND +
    shadow(96, 40) +
    figure({
      root: { x: 106, y: 90 },
      torso: 174,
      head: 4,
      // hands planted behind the hips, propping the tall spine
      armF: { at: SH, sh: -196, el: -16 },
      armN: { at: [0, L.torso - 6], sh: -200, el: -18 },
      legF: { hip: 112, knee: -108, ankle: 88, far: true },
      legN: {
        hip: 106,
        knee: -104,
        ankle: 84,
        kneeAnim: { a: -104, b: -148 },
      },
    }) +
    action(swoosh('M 82 100 Q 74 92 78 82') + tick(74, 88, 78, 82)),
);

// One-leg stance, hinged over, back leg long — the pelvis rotates open and
// closed over the standing hip (rd-rock carries the rotation).
REHAB_DEMOS['hip-airplane'] = svg(
  GROUND +
    shadow(100, 30) +
    figure({
      wrap: 'rd-rock',
      wrapStyle: 'transform-origin:60% 55%',
      root: { x: 108, y: 68 },
      torso: 95,
      head: -8,
      // arms straight out in front, horizontal — keeps this off all-fours,
      // which is what a hanging arm reads as at this torso angle
      armF: { at: SH, sh: -8, el: 4 },
      armN: { at: [0, L.torso - 6], sh: -2, el: -4 },
      legF: { hip: -95, knee: -4, ankle: -58, far: true },
      legN: { hip: -4, knee: -2, ankle: -86 },
    }) +
    action(swoosh('M 118 52 Q 130 60 126 72') + tick(120, 70, 126, 72)),
);

// Side-lying, stacked — the top leg lifts up and slightly back.
REHAB_DEMOS['side-hip-abduction'] = svg(
  GROUND +
    shadow(108, 54) +
    figure({
      root: { x: 108, y: 94 },
      torso: 91,
      head: -4,
      // bottom arm long overhead along the floor, top hand braced in front
      armF: { at: SH, sh: -4, el: 2 },
      armN: { at: [0, L.torso - 6], sh: -68, el: 44 },
      legF: { hip: -89, knee: -2, ankle: -88, far: true },
      legN: {
        hip: -112,
        knee: -2,
        ankle: -66,
        anim: { a: -89, b: -112 },
      },
    }) +
    action(swoosh('M 140 78 Q 152 72 162 76') + tick(156, 70, 162, 76)),
);

// Same stack, top leg crossed over in front — now the BOTTOM leg lifts.
REHAB_DEMOS['side-hip-adduction'] = svg(
  GROUND +
    shadow(108, 54) +
    figure({
      root: { x: 108, y: 94 },
      torso: 91,
      head: -4,
      armF: { at: SH, sh: -4, el: 2 },
      armN: { at: [0, L.torso - 6], sh: -68, el: 44 },
      // bottom (far) leg is the working one — it lifts toward the top leg
      legF: {
        hip: -104,
        knee: -2,
        ankle: -74,
        far: true,
        anim: { a: -89, b: -104 },
      },
      // top leg crossed over: knee high, shin dropping to the floor in front
      legN: { hip: -140, knee: 150, ankle: 80 },
    }) +
    action(swoosh('M 138 92 Q 148 86 156 88') + tick(150, 82, 156, 88)),
);

// Seated tall, legs long, one straight leg lifted and held.
REHAB_DEMOS['hip-flexor-lift'] = svg(
  GROUND +
    shadow(92, 46) +
    figure({
      root: { x: 108, y: 92 },
      torso: 176,
      head: 4,
      armF: { at: SH, sh: -178, el: -6 },
      armN: { at: [0, L.torso - 6], sh: -182, el: -8 },
      legF: { hip: 92, knee: -2, ankle: -32, far: true },
      legN: {
        hip: 116,
        knee: -2,
        ankle: -30,
        anim: { a: 94, b: 116 },
      },
    }) +
    action(swoosh('M 70 78 Q 62 68 66 58') + tick(62, 64, 66, 58)),
);

// Side plank driven high — the burn belongs in the side of the low back, so
// the emphasis ticks sit at the waist, not the shoulder.
REHAB_DEMOS['ql-plank'] = svg(
  GROUND +
    shadow(102, 56) +
    figure({
      wrap: 'rd-pulse',
      wrapStyle: 'transform-origin:78% 92%',
      root: { x: 104, y: 82 },
      torso: 104,
      head: -8,
      armF: { at: SH, sh: -99, el: 88 },
      armN: { at: [0, L.torso - 7], sh: -58, el: -18 },
      legF: { hip: -64, knee: 0, ankle: -26, far: true },
      legN: { hip: -68, knee: 0, ankle: -28 },
    }) +
    action(tick(104, 74, 106, 62) + tick(112, 76, 115, 64, 2.6)),
);

// Front plank on the elbows — one line, held.
REHAB_DEMOS.plank = svg(
  GROUND +
    shadow(106, 58) +
    figure({
      wrap: 'rd-pulse',
      wrapStyle: 'transform-origin:80% 30%',
      root: { x: 112, y: 84 },
      torso: 94,
      head: -12,
      armF: { at: SH, sh: -94, el: 90 },
      armN: { at: [0, L.torso - 6], sh: -90, el: 88 },
      legF: { hip: -86, knee: -4, ankle: 98, far: true },
      legN: { hip: -90, knee: -4, ankle: 96 },
    }) +
    action(tick(96, 76, 96, 66, 2.6) + tick(120, 76, 120, 66, 2.6)),
);

// Roman chair: hips on the pad, ankles under the rollers, lift to straight and
// never past it. Static pose holds the top (straight) position.
const ROMAN_PAD =
  `<g transform="translate(112 76) rotate(-45)">
  <rect x="-15" y="-8" width="30" height="16" rx="4" fill="#2e2e2e" ${SEP}/></g>` +
  `<line x1="112" y1="80" x2="136" y2="102" ${PROP}/>` +
  `<circle cx="138" cy="99" r="5" fill="#2e2e2e" ${SEP}/>` +
  `<circle cx="138" cy="88" r="5" fill="#2e2e2e" ${SEP}/>`;
REHAB_DEMOS['back-extension'] = svg(
  GROUND +
    ROMAN_PAD +
    figure({
      root: { x: 112, y: 72 },
      torso: 135,
      torsoAnim: { a: 78, b: 135, dur: '5s' },
      head: 6,
      // arms simply hanging — crossed arms at this angle read as a hook
      armF: { at: SH, sh: -135, el: 2 },
      armN: { at: [0, L.torso - 6], sh: -131, el: -2 },
      legF: { hip: -47, knee: -2, ankle: 62, far: true },
      legN: { hip: -43, knee: -2, ankle: 58 },
    }) +
    action(swoosh('M 74 84 Q 74 66 86 54') + tick(80, 58, 86, 54)),
);

// On your back, hips to the wall, legs straight up and falling wide. The
// figure is the far leg splayed away and the near leg riding the wall.
REHAB_DEMOS['wall-groin-stretch'] = svg(
  GROUND +
    WALL(168) +
    shadow(128, 44) +
    figure({
      root: { x: 150, y: 94 },
      torso: 92,
      head: 2,
      armF: { at: SH, sh: -92, el: 4 },
      armN: { at: [0, L.torso - 6], sh: -88, el: -4 },
      legF: { hip: 156, knee: 2, ankle: 26, far: true },
      legN: { hip: 202, knee: -2, ankle: -26 },
    }) +
    action(tick(140, 74, 132, 70) + tick(160, 74, 168, 70)),
);

// Sitting in 90/90 — push the floor away and come up tall over the front hip.
REHAB_DEMOS['90-90-pushup'] = svg(
  GROUND +
    shadow(104, 50) +
    figure({
      root: { x: 108, y: 84 },
      rootAnim: { a: '0 9', b: '0 0', dur: '5s' },
      torso: 172,
      torsoAnim: { a: 158, b: 172, dur: '5s' },
      head: 4,
      // front hand planted on the floor, back arm free
      armF: { at: SH, sh: -186, el: -10 },
      armN: { at: [0, L.torso - 6], sh: -158, el: -22 },
      // front leg: thigh across, shin folded back — 90 at the hip and knee
      legN: { hip: 96, knee: -80, ankle: 66 },
      // back leg: thigh behind, shin folded away
      legF: { hip: -72, knee: 86, ankle: -60, far: true },
    }) +
    action(swoosh('M 88 62 Q 86 48 96 40') + tick(90, 44, 96, 40)),
);

// Back foot up the couch, front foot planted, tail tucked and chest tall.
REHAB_DEMOS['couch-stretch'] = svg(
  GROUND +
    BOX(146, 68, 48, 36) +
    shadow(112, 40) +
    figure({
      root: { x: 114, y: 72 },
      torso: 176,
      head: 2,
      armF: { at: SH, sh: -172, el: -14 },
      // near hand rests on the front thigh
      armN: { at: [0, L.torso - 6], sh: -142, el: -46 },
      // back shin runs up to the couch, foot flat along its top edge
      legF: { hip: -62, knee: -62, ankle: 34, far: true },
      legN: { hip: 56, knee: -56, ankle: 88 },
    }) +
    action(tick(122, 78, 130, 76) + tick(120, 86, 128, 84, 2.6)),
);

// Hinged over, hands down, legs near-straight — one knee bends as the other
// straightens, and you keep walking.
REHAB_DEMOS['elephant-walk'] = svg(
  GROUND +
    shadow(96, 44) +
    figure({
      // deep hinge so the hands actually reach the floor — with a level torso
      // the arms stop short and the figure reads as hovering
      root: { x: 110, y: 68 },
      torso: 82,
      head: -18,
      armF: { at: SH, sh: -82, el: 2 },
      armN: { at: [0, L.torso - 6], sh: -78, el: -2 },
      legF: {
        hip: 4,
        knee: 2,
        ankle: 86,
        far: true,
        kneeAnim: { a: 2, b: 38, dur: '3s' },
      },
      legN: {
        hip: -4,
        knee: 36,
        ankle: -84,
        kneeAnim: { a: 36, b: 0, dur: '3s' },
      },
    }) +
    action(
      swoosh('M 128 76 Q 136 84 132 94', 2.6) +
        swoosh('M 96 96 Q 88 90 90 82', 2.6),
    ),
);

// ── CrossFit movements + the cardio stations (2026-08-10) ───────────────────
// All standing except the crawl, so they hang off the shared `standing` rig.
// Static attributes hold the working end of each movement (reduced motion
// freezes there); the loop is the small part that repeats.
const RACKED = { sh: -180, el: 120 };

PROGRAM_DEMOS['diamond-pushup'] = svg(
  GROUND +
    shadow(100, 48) +
    // plank low over the floor, hands stacked narrow under the chest
    figure({
      ...standing({
        root: { x: 96, y: 74, rot: -84 },
        head: 4,
        // both arms drive under the chest, hands meeting at the midline
        armF: {
          at: [-2, 26],
          sh: 78,
          el: -18,
          anim: { a: 106, b: 78 },
          elAnim: { a: -74, b: -18 },
        },
        armN: {
          at: [2, 26],
          sh: 82,
          el: -14,
          anim: { a: 110, b: 82 },
          elAnim: { a: -78, b: -14 },
        },
        legF: { hip: 4, knee: 2, ankle: 88, far: true },
        legN: { hip: 6, knee: 2, ankle: 86 },
      }),
    }) +
    action(swoosh('M 60 44 Q 56 34 62 26', 2.6)),
);

PROGRAM_DEMOS['db-hang-clean-press'] = svg(
  GROUND +
    shadow(100, 30) +
    figure(
      standing({
        head: 2,
        // one flow: bells from the hang to overhead — hips snap, spine tall
        armN: {
          at: [2.5, 27],
          sh: -150,
          el: -10,
          hand: DB(0, L.farm),
          anim: { a: -150, b: 0 },
          elAnim: { a: -10, b: 0 },
        },
        armF: {
          at: [-2.5, 27],
          sh: 150,
          el: 10,
          hand: DB(0, L.farm),
          anim: { a: 150, b: 0 },
          elAnim: { a: 10, b: 0 },
        },
        // hinge stops at the knee; the snap is hips, never the back
        legF: { hip: 10, knee: 8, ankle: 78, far: true },
        legN: { hip: -10, knee: -8, ankle: -78 },
      }),
    ) +
    action(swoosh('M 122 60 Q 126 34 120 14') + tick(114, 20, 120, 14)),
);

PROGRAM_DEMOS['db-push-press'] = svg(
  GROUND +
    shadow(100, 30) +
    figure(
      standing({
        head: 2,
        // near arm punched overhead, far arm still racked at the shoulder
        armN: {
          at: [2.5, 27],
          sh: 0,
          el: 0,
          hand: DB(0, L.farm),
          anim: { a: -180, b: 0 },
        },
        armF: { at: [-2.5, 27], ...RACKED, hand: DB(0, L.farm) },
        // the dip lives in the knees — the spine never moves
        legF: { hip: 6, knee: 6, ankle: 82, far: true },
        legN: { hip: -6, knee: -6, ankle: -82 },
      }),
    ) +
    action(swoosh('M 118 34 Q 116 22 120 12') + tick(114, 18, 120, 12)),
);

PROGRAM_DEMOS['db-hang-snatch'] = svg(
  GROUND +
    shadow(100, 34) +
    figure({
      ...standing({
        root: { x: 102, y: 68 },
        head: -6,
        armF: { at: [-2.5, 27], sh: -152, el: 4 },
        legF: { hip: 12, knee: -10, ankle: 84, far: true },
        legN: { hip: -8, knee: -8, ankle: -80 },
      }),
      // The hang: hinged only to just above the knee, caught mid-pull as the
      // hips snap. A deeper hinge here reads as a bent-over row, which is the
      // wrong movement AND the wrong depth to be teaching.
      torso: 166,
      armN: {
        at: [2.5, 27],
        sh: -166,
        el: 4,
        hand: DB(0, L.farm),
        anim: { a: -166, b: -150 },
      },
    }) +
    action(
      swoosh('M 84 76 Q 70 48 80 22', 3.4) +
        tick(72, 32, 80, 22) +
        tick(88, 32, 80, 22, 2.6),
    ),
);

PROGRAM_DEMOS['db-front-rack-lunge'] = svg(
  GROUND +
    shadow(102, 44) +
    figure(
      standing({
        root: { x: 106, y: 70 },
        head: 2,
        armF: { at: [-2.5, 27], ...RACKED, hand: DB(0, L.farm) },
        armN: { at: [2.5, 27], ...RACKED, hand: DB(0, L.farm) },
        // front leg loaded and vertical-shinned, back knee dropped under
        legN: { hip: 42, knee: -42, ankle: 88 },
        legF: { hip: -20, knee: -84, ankle: -58, far: true },
      }),
    ) +
    action(tick(92, 96, 86, 96) + tick(92, 88, 86, 88, 2.6)),
);
PROGRAM_DEMOS['reverse-lunge'] = svg(
  GROUND +
    shadow(102, 44) +
    figure(
      standing({
        root: { x: 106, y: 70 },
        head: 2,
        armF: { at: [-2.5, 27], sh: 168, el: -14 },
        armN: { at: [2.5, 27], sh: -172, el: 16 },
        legN: { hip: 42, knee: -42, ankle: 88 },
        legF: { hip: -20, knee: -84, ankle: -58, far: true },
      }),
    ) +
    action(swoosh('M 128 74 Q 140 78 138 90', 2.6) + tick(134, 86, 138, 90)),
);

PROGRAM_DEMOS['jumping-jack'] = svg(
  GROUND +
    shadow(100, 40) +
    figure({
      ...standing({
        head: 2,
        // arms overhead, split fore/aft so the profile still reads as "wide"
        armF: { at: [-2.5, 27], sh: 18, el: 6, anim: { a: 168, b: 18 } },
        armN: { at: [2.5, 27], sh: -14, el: -6, anim: { a: -172, b: -14 } },
        legF: { hip: 22, knee: 4, ankle: 68, far: true },
        legN: { hip: -22, knee: -4, ankle: -68 },
      }),
      rootAnim: { a: '0 3', b: '0 0', dur: '1s', kt: '0;.35;.5;.85;1' },
    }) +
    action(
      swoosh('M 70 40 Q 66 26 74 16', 2.6) +
        swoosh('M 130 40 Q 134 26 126 16', 2.6),
    ),
);

PROGRAM_DEMOS['db-kickback'] = svg(
  GROUND +
    shadow(100, 44) +
    // incline bench, chest down — same station as the chest-supported row
    `<rect x="62" y="52" width="76" height="7" rx="3" fill="#4a4a4a" transform="rotate(-18 100 56)"/>
     <rect x="84" y="60" width="6" height="26" fill="#3a3a3a"/>
     <rect x="116" y="52" width="6" height="34" fill="#3a3a3a"/>` +
    figure({
      ...standing({
        root: { x: 96, y: 46, rot: -72 },
        head: 14,
        // working arm pinned high, forearm animating from hang to lockout
        armF: {
          at: [-2.5, 27],
          sh: 60,
          el: -90,
          elAnim: { a: -90, b: -4 },
          hand: '<rect x="-3" y="14" width="6" height="10" rx="2" fill="#2e2e2e"/>',
        },
        armN: { at: [2.5, 27], sh: 95, el: -8 },
        legF: { hip: 74, knee: 62, ankle: 30, far: true },
        legN: { hip: 80, knee: 70, ankle: 24 },
      }),
    }) +
    action(swoosh('M 128 58 Q 138 62 144 70', 2.6)),
);

PROGRAM_DEMOS['shadow-boxing'] = svg(
  GROUND +
    shadow(100, 40) +
    figure({
      ...standing({
        root: { x: 100, y: 70, rot: 5 },
        head: 8,
        // guard hand glued to the chin; lead arm snaps guard -> full jab
        armF: {
          at: [-2.5, 27],
          sh: 108,
          el: -128,
          anim: { a: 100, b: 8 },
          elAnim: { a: -128, b: -6 },
        },
        armN: { at: [2.5, 27], sh: -112, el: 128 },
        // boxer base: staggered, knees soft, weight on the balls of the feet
        legF: { hip: 16, knee: -10, ankle: 62, far: true },
        legN: { hip: -14, knee: 8, ankle: -34 },
      }),
      rootAnim: { a: '0 1.5', b: '0 0', dur: '0.7s', kt: '0;.4;.55;.9;1' },
    }) +
    action(swoosh('M 136 30 Q 146 26 154 30', 2.6)),
);

PROGRAM_DEMOS['high-knees'] = svg(
  GROUND +
    shadow(100, 30) +
    figure({
      ...standing({
        head: 0,
        armF: { at: [-2.5, 27], sh: 140, el: -70 },
        armN: { at: [2.5, 27], sh: -140, el: 70 },
        // stance leg tall, drive leg at hip height with the shin hanging
        legF: { hip: 4, knee: 2, ankle: 86, far: true },
        legN: {
          hip: -95,
          knee: -75,
          ankle: -40,
          anim: { a: -20, b: -95 },
          kneeAnim: { a: -10, b: -75 },
        },
      }),
      rootAnim: { a: '0 2', b: '0 0', dur: '0.9s', kt: '0;.35;.5;.85;1' },
    }) +
    action(swoosh('M 76 62 Q 70 52 76 44', 2.6)),
);

PROGRAM_DEMOS['skater-bound'] = svg(
  GROUND +
    shadow(96, 40) +
    figure(
      standing({
        root: { x: 104, y: 70, rot: -6 },
        head: 6,
        armF: { at: [-2.5, 27], sh: 150, el: -40 },
        armN: { at: [2.5, 27], sh: -132, el: -30 },
        // landing leg loaded and slightly bent, trail leg swept behind
        legN: { hip: 6, knee: -14, ankle: 82 },
        legF: { hip: -46, knee: -34, ankle: -50, far: true },
      }),
    ) +
    action(swoosh('M 140 62 Q 156 66 152 80') + tick(148, 76, 152, 80)),
);

PROGRAM_DEMOS['bear-crawl'] = svg(
  GROUND +
    shadow(100, 56) +
    figure({
      root: { x: 118, y: 74 },
      torso: 90,
      head: -16,
      // hands under shoulders, one arm stepping through
      armF: { at: SH, sh: -90, el: 2 },
      armN: {
        at: [0, L.torso - 6],
        sh: -72,
        el: -14,
        anim: { a: -90, b: -72 },
      },
      // knees an inch off the floor — the whole point of the movement
      legF: { hip: 4, knee: -78, ankle: 66, far: true },
      legN: {
        hip: -14,
        knee: -70,
        ankle: 60,
        anim: { a: 4, b: -14 },
      },
    }) +
    action(tick(126, 98, 126, 92, 2.6) + tick(112, 98, 112, 92, 2.6)),
);

PROGRAM_DEMOS['supinated-curl'] = PROGRAM_DEMOS['hammer-curl'];
PROGRAM_DEMOS['reverse-wrist-curl'] = PROGRAM_DEMOS['wrist-curl'];
// Sanctioned-alternate demos alias their base movement's figure until each
// gets its own art.
PROGRAM_DEMOS['pull-up-bw'] = PROGRAM_DEMOS['pull-up'];
PROGRAM_DEMOS['db-split-squat'] = PROGRAM_DEMOS['rfe-split-squat'];
PROGRAM_DEMOS['db-floor-press'] = PROGRAM_DEMOS['floor-press'];
PROGRAM_DEMOS['incline-db-press'] = PROGRAM_DEMOS['floor-press'];
PROGRAM_DEMOS['db-bench-press'] = PROGRAM_DEMOS['floor-press'];
PROGRAM_DEMOS.sprint = PROGRAM_DEMOS['high-knees'];
// the suicides run the same rig until their own art lands (2026-12-02)
PROGRAM_DEMOS.suicide = PROGRAM_DEMOS['high-knees'];
// the thruster and the burpee borrow the push press and the push-up (2026-12-02)
PROGRAM_DEMOS['db-thruster'] = PROGRAM_DEMOS['db-push-press'];
PROGRAM_DEMOS.burpee = PROGRAM_DEMOS['push-up'];
// the four-week loop's new moves borrow their closest figure (2026-12-02)
PROGRAM_DEMOS['hand-release-pushup'] = PROGRAM_DEMOS['push-up'];
PROGRAM_DEMOS['curl-to-press'] = PROGRAM_DEMOS['hammer-curl'];
PROGRAM_DEMOS['chin-up'] = PROGRAM_DEMOS['pull-up'];
PROGRAM_DEMOS['db-reverse-lunge'] = PROGRAM_DEMOS['rfe-split-squat'];
PROGRAM_DEMOS['lateral-shuffle'] = PROGRAM_DEMOS['high-knees'];
PROGRAM_DEMOS['chest-supported-row'] = PROGRAM_DEMOS['cable-row-1arm'];
// the athletic swaps (2026-12-26)
PROGRAM_DEMOS['single-leg-box-squat'] = PROGRAM_DEMOS['box-squat'];
PROGRAM_DEMOS['pike-pushup'] = PROGRAM_DEMOS['push-up'];
PROGRAM_DEMOS['archer-pushup'] = PROGRAM_DEMOS['push-up'];
// rings (2026-10-09) — rig fallbacks until their art is generated
PROGRAM_DEMOS['ring-dip'] = PROGRAM_DEMOS['diamond-pushup'];
PROGRAM_DEMOS['ring-row'] = PROGRAM_DEMOS['cable-row-1arm'];
// 2026-10-10 rework — rig fallbacks behind the generated art
PROGRAM_DEMOS['db-calf-raise'] = PROGRAM_DEMOS['farmer-carry'];
PROGRAM_DEMOS['slider-leg-curl'] =
  REHAB_DEMOS['glute-bridge'] || PROGRAM_DEMOS['push-up'];
PROGRAM_DEMOS['lying-db-extension'] = PROGRAM_DEMOS['floor-press'];
PROGRAM_DEMOS['incline-y-raise'] = PROGRAM_DEMOS['chest-supported-row'];
PROGRAM_DEMOS['cable-lateral-raise'] = PROGRAM_DEMOS['db-lateral-raise'];
PROGRAM_DEMOS['reverse-curl'] = PROGRAM_DEMOS['hammer-curl'];
PROGRAM_DEMOS['cable-fly-low'] = PROGRAM_DEMOS['band-fly'];
PROGRAM_DEMOS['band-pull-apart'] = PROGRAM_DEMOS['face-pull'];

// Fallback until the art batch generates the real illustration (2026-08-11):
// the elephant walk shows the same PATTERN — a long-spine fold at the hips —
// which is the entire teaching point of the seated version.
REHAB_DEMOS['seated-good-morning'] = REHAB_DEMOS['elephant-walk'];
// after band-pull-apart exists (round-7 test QA: aliased too early, it was undefined)
PROGRAM_DEMOS['pallof-press'] = PROGRAM_DEMOS['band-pull-apart'];
PROGRAM_DEMOS['cable-leg-curl'] = PROGRAM_DEMOS['slider-leg-curl'];
// 2026-10-20 core: drawn fallbacks for when the generated art isn't there
// (public/rehab/<id>-a/b.webp shows first when it is)
REHAB_DEMOS['hollow-hold'] = REHAB_DEMOS['mcgill-curlup'];
REHAB_DEMOS['lying-leg-raise'] = REHAB_DEMOS['mcgill-curlup'];
PROGRAM_DEMOS['db-hang-clean'] = PROGRAM_DEMOS['db-hang-clean-press'];
