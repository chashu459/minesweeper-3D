import * as THREE from "three";

export type ClueState = "active" | "ready" | "resolved" | "overflagged";

const NUMBER_COLORS: Record<number, string> = {
  1: "#38bdf8",
  2: "#4ade80",
  3: "#facc15",
  4: "#fb923c",
  5: "#f87171",
  6: "#e879f9",
  7: "#a78bfa",
  8: "#f43f5e",
};

// Swap radialSegments from 6 (hexagons) to 4 (squares) if you prefer square rings!
const FLAG_RING_COUNT = 6;
const FLAG_RING_SIDES = 6; // Crisp 4-sided square hypercube frames
const FLAG_CORE_GEO = new THREE.OctahedronGeometry(0.2, 0);
const FLAG_RING_GEO = new THREE.TorusGeometry(0.45, 0.011, 6, FLAG_RING_SIDES);
const FLAG_GLOW_GEO = new THREE.TorusGeometry(0.45, 0.028, 6, FLAG_RING_SIDES);

const FLAG_CORE_MAT_DEFAULT = new THREE.MeshPhysicalMaterial({
  color: 0xf43f5e,
  emissive: 0x9f1239,
  emissiveIntensity: 0.45,
  roughness: 0.15,
  metalness: 0.2,
  clearcoat: 0.9,
  flatShading: true,
});

const FLAG_CORE_MAT_HIGHLIGHT = new THREE.MeshPhysicalMaterial({
  color: 0xfda4af,
  emissive: 0xe11d48,
  emissiveIntensity: 0.75,
  roughness: 0.12,
  metalness: 0.25,
  clearcoat: 1.0,
  flatShading: true,
});

const FLAG_RING_MAT_DEFAULT = new THREE.MeshBasicMaterial({
  color: 0xfda4af,
  transparent: true,
  opacity: 0.72,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const FLAG_RING_MAT_HIGHLIGHT = new THREE.MeshBasicMaterial({
  color: 0xffe4e6,
  transparent: true,
  opacity: 0.92,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const FLAG_GLOW_MAT = new THREE.MeshBasicMaterial({
  color: 0xf43f5e,
  transparent: true,
  opacity: 0.22,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

export function createFlagDiamond(isHighlighted = false): THREE.Group {
  const group = new THREE.Group();

  // Compact faceted crimson core (kept named 'flag-crystal' so BoardView raycasting works as-is)
  const core = new THREE.Mesh(
    FLAG_CORE_GEO,
    isHighlighted ? FLAG_CORE_MAT_HIGHLIGHT : FLAG_CORE_MAT_DEFAULT,
  );
  core.name = "flag-crystal";
  group.add(core);

  // 3 intersecting hexagonal (or square) orbital rings
  const ringsGroup = new THREE.Group();
  ringsGroup.name = "flag-rings";

  for (let i = 0; i < FLAG_RING_COUNT; i++) {
    const pivot = new THREE.Group();
    pivot.rotation.z = (i * Math.PI) / FLAG_RING_COUNT;

    const ringHolder = new THREE.Group();
    ringHolder.rotation.x = Math.PI * (0.28 + (i % 2) * 0.14); // Alternate inclinations for fuller 3D coverage

    const ring = new THREE.Mesh(
      FLAG_RING_GEO,
      isHighlighted ? FLAG_RING_MAT_HIGHLIGHT : FLAG_RING_MAT_DEFAULT,
    );
    ring.name = "flag-ring-core";
    ringHolder.add(ring);

    const glow = new THREE.Mesh(FLAG_GLOW_GEO, FLAG_GLOW_MAT);
    ringHolder.add(glow);

    pivot.add(ringHolder);
    ringsGroup.add(pivot);
  }

  group.add(ringsGroup);
  return group;
}

export function updateFlagDiamond(
  group: THREE.Group,
  isHighlighted: boolean,
): void {
  const core = group.getObjectByName("flag-crystal") as THREE.Mesh | undefined;
  if (core) {
    core.material = isHighlighted
      ? FLAG_CORE_MAT_HIGHLIGHT
      : FLAG_CORE_MAT_DEFAULT;
  }

  const ringsGroup = group.getObjectByName("flag-rings");
  if (ringsGroup) {
    ringsGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.name === "flag-ring-core") {
        obj.material = isHighlighted
          ? FLAG_RING_MAT_HIGHLIGHT
          : FLAG_RING_MAT_DEFAULT;
      }
    });
  }
}

export const CUBE_MATERIALS = {
  // 1. Satin Brushed Slate (calm, architectural default)
  default: new THREE.MeshPhysicalMaterial({
    color: 0x64748b,
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 0.45,
    clearcoatRoughness: 0.22,
  }),

  // 2. Glossy Ice-Blue Ceramic (crisp lacquer shine under cursor)
  hover: new THREE.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0369a1,
    emissiveIntensity: 0.22,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  }),

  // 3. Luminous Seafoam-Cyan Stone (26 neighbors of an inspected/hovered clue orb)
  chordCandidate: new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0f766e,
    emissiveIntensity: 0.28,
    roughness: 0.48,
    metalness: 0.15,
    clearcoat: 0.55,
    clearcoatRoughness: 0.25,
  }),

  // 4. Polished Honey-Amber Crystal (focused unrevealed pivot block)
  focusedCenter: new THREE.MeshPhysicalMaterial({
    color: 0xfcd34d,
    emissive: 0xd97706,
    emissiveIntensity: 0.32,
    roughness: 0.16,
    metalness: 0.25,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
  }),

  // 5. Soft Matte Pale Yellow (warm matte finish matching the golden focus halo)
  focusedNeighbor: new THREE.MeshPhysicalMaterial({
    color: 0xfef08a,
    emissive: 0xca8a04,
    emissiveIntensity: 0.16,
    roughness: 0.74,
    metalness: 0.05,
    clearcoat: 0.1,
  }),

  // 6. Luminous Lime-Emerald Crystal (natural color blend where yellow focus & teal hover overlap)
  overlapNeighbor: new THREE.MeshPhysicalMaterial({
    color: 0xbef264,
    emissive: 0x4d7c0f,
    emissiveIntensity: 0.28,
    roughness: 0.18,
    metalness: 0.25,
    clearcoat: 0.85,
  }),

  // 7. Glossy Rose-Crimson Flag Cube
  flagged: new THREE.MeshPhysicalMaterial({
    color: 0xf43f5e,
    emissive: 0x9f1239,
    emissiveIntensity: 0.32,
    roughness: 0.2,
    metalness: 0.18,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
  }),

  // 8. Luminous Coral-Pink Flag (inside hovered clue's 26 neighbors)
  flaggedHighlight: new THREE.MeshPhysicalMaterial({
    color: 0xfda4af,
    emissive: 0xe11d48,
    emissiveIntensity: 0.6,
    roughness: 0.16,
    metalness: 0.2,
    clearcoat: 0.95,
    clearcoatRoughness: 0.1,
  }),

  // 8. Cool Cobalt-Blue Flag (inside a hovered clue's 26-neighbor zone)
  flaggedNeighbor: new THREE.MeshPhysicalMaterial({
    color: 0x60a5fa,
    emissive: 0x2563eb,
    emissiveIntensity: 0.48,
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  }),

  // 8b. Warm Peach-Gold Flag (inside a focused cell's 26-neighbor zone)
  flaggedFocusNeighbor: new THREE.MeshPhysicalMaterial({
    color: 0xfb923c,
    emissive: 0xd97706,
    emissiveIntensity: 0.42,
    roughness: 0.18,
    metalness: 0.22,
    clearcoat: 0.9,
    clearcoatRoughness: 0.14,
  }),

  // 8c. Bright Amber-Gold Flag (when the flagged cell itself is the focused pivot)
  flaggedFocused: new THREE.MeshPhysicalMaterial({
    color: 0xfbbf24,
    emissive: 0xd97706,
    emissiveIntensity: 0.48,
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  }),
  // 8d. Teal-Mint Flag (inside BOTH a hovered clue and a focused cell's 26-neighbor zones)
  flaggedOverlap: new THREE.MeshPhysicalMaterial({
    color: 0x2dd4bf,
    emissive: 0x0f766e,
    emissiveIntensity: 0.48,
    roughness: 0.16,
    metalness: 0.22,
    clearcoat: 0.92,
    clearcoatRoughness: 0.12,
  }),

  // 9. Satin Crimson Core (unflagged mines revealed at loss)
  mine: new THREE.MeshPhysicalMaterial({
    color: 0xdc2626,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.3,
    roughness: 0.45,
    metalness: 0.2,
    clearcoat: 0.4,
  }),

  // 10. Obsidian Black (the specific mine you clicked/chorded that detonated)
  detonatedMine: new THREE.MeshPhysicalMaterial({
    color: 0x090d16,
    emissive: 0x450a0a,
    emissiveIntensity: 0.35,
    roughness: 0.22,
    metalness: 0.3,
    clearcoat: 0.85,
  }),

  // 11. Emerald Crystal (correctly flagged mine at game end)
  flaggedCorrect: new THREE.MeshPhysicalMaterial({
    color: 0x10b981,
    emissive: 0x047857,
    emissiveIntensity: 0.35,
    roughness: 0.2,
    metalness: 0.2,
    clearcoat: 0.85,
  }),

  // 12. Muted Slate-Ash (incorrectly placed flag on a safe cell at game loss)
  flaggedWrong: new THREE.MeshPhysicalMaterial({
    color: 0x475569,
    emissive: 0x7f1d1d,
    emissiveIntensity: 0.25,
    roughness: 0.65,
    metalness: 0.1,
  }),
};

export const LINE_MATERIALS = {
  outer: new THREE.LineBasicMaterial({
    color: 0x94a3b8,
    transparent: true,
    opacity: 0.35,
  }),
  faint: new THREE.LineBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.16,
  }),
  cubeHover: new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.92,
  }),
  chord: new THREE.LineBasicMaterial({
    color: 0x2dd4bf,
    transparent: true,
    opacity: 0.64,
  }),
  focusedCenter: new THREE.LineBasicMaterial({
    color: 0xf59e0b,
    transparent: true,
    opacity: 0.95,
  }),
  focusedNeighbor: new THREE.LineBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.62,
  }),
  overlapNeighbor: new THREE.LineBasicMaterial({
    color: 0xa3e635,
    transparent: true,
    opacity: 0.72,
  }),
  flagHighlight: new THREE.LineBasicMaterial({
    color: 0x93c5fd,
    transparent: true,
    opacity: 0.92,
  }),
  flagFocusHighlight: new THREE.LineBasicMaterial({
    color: 0xfdba74,
    transparent: true,
    opacity: 0.92,
  }),
  flagOverlapHighlight: new THREE.LineBasicMaterial({
    color: 0x5eead4,
    transparent: true,
    opacity: 0.95,
  }),

  error: new THREE.LineBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.95,
  }),
  flagCorrect: new THREE.LineBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.95,
  }),
  hintSource: new THREE.LineBasicMaterial({
    color: 0x38bdf8,
    transparent: true,
    opacity: 0.95,
  }),
};

const textureCache = new Map<string, THREE.CanvasTexture>();

export function getBadgeTexture(
  num: number,
  state: ClueState,
): THREE.CanvasTexture {
  const cacheKey = `${num}-${state}`;
  const cached = textureCache.get(cacheKey);
  if (cached) return cached;

  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  const baseColor = NUMBER_COLORS[num] ?? "#ffffff";

  if (state === "overflagged") {
    drawRing(ctx, "rgba(127, 29, 29, 0.94)", "#ef4444", "#fca5a5", 7);
    drawText(ctx, String(num), "#fef2f2", 64);
  } else if (state === "resolved") {
    drawRing(ctx, "rgba(15, 23, 42, 0.72)", "#64748b", null, 4, 44);
    drawText(ctx, String(num), "#94a3b8", 58);
  } else if (state === "ready") {
    drawRing(ctx, "#f0f9ff", baseColor, "#38bdf8", 8, 48);
    drawText(ctx, String(num), "#0f172a", 66);
  } else {
    drawRing(ctx, "rgba(15, 23, 42, 0.9)", baseColor, null, 5, 48);
    drawText(ctx, String(num), baseColor, 64);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(cacheKey, texture);
  return texture;
}

export function createNumberSprite(
  num: number,
  state: ClueState = "active",
): THREE.Sprite {
  const material = new THREE.SpriteMaterial({
    map: getBadgeTexture(num, state),
    depthTest: true,
    transparent: true,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(0.48, 0.48, 0.48);
  return sprite;
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  fill: string,
  outerStroke: string,
  innerStroke: string | null,
  lineWidth = 5,
  radius = 60,
): void {
  const cx = 64;
  const cy = 64;

  // Fill the entire coin face to the outer rim so there is zero gap against COIN_RIM_GEO
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(cx, cy, 63, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = outerStroke;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.arc(cx, cy, radius, 0, Math.PI * 2);
  ctx.stroke();

  if (innerStroke) {
    ctx.strokeStyle = innerStroke;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius - 8, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function drawText(
  ctx: CanvasRenderingContext2D,
  text: string,
  color: string,
  size: number,
): void {
  ctx.font = `bold ${size}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.fillText(text, 64, 67);
}

const ORB_GEO = new THREE.SphereGeometry(0.46, 24, 18);
const COIN_RIM_GEO = new THREE.CylinderGeometry(0.31, 0.31, 0.036, 32, 1, true);
COIN_RIM_GEO.rotateX(Math.PI / 2);
const COIN_FACE_GEO = new THREE.CircleGeometry(0.31, 32);

const COIN_RIM_MAT = new THREE.MeshStandardMaterial({
  color: 0xe2e8f0,
  roughness: 0.3,
  metalness: 0.4,
  transparent: true,
});

const CLUE_COLORS: Record<number, number> = {
  1: 0x38bdf8,
  2: 0x4ade80,
  3: 0xf87171,
  4: 0xc084fc,
  5: 0xfbbf24,
  6: 0x2dd4bf,
  7: 0xf472b6,
  8: 0xe2e8f0,
};
const HALO_CORE_GEO = new THREE.TorusGeometry(0.56, 0.013, 8, 48);
const HALO_GLOW_GEO = new THREE.TorusGeometry(0.56, 0.042, 8, 48);

const HALO_CORE_MAT = new THREE.MeshBasicMaterial({
  color: 0xfef9c3, // Warm champagne-cream core
  transparent: true,
  opacity: 0.68,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

const HALO_GLOW_MAT = new THREE.MeshBasicMaterial({
  color: 0xfde047, // Soft warm gold outer fuzz
  transparent: true,
  opacity: 0.24,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

function createSoftAuraTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(
    size / 2,
    size / 2,
    8,
    size / 2,
    size / 2,
    size / 2,
  );
  grad.addColorStop(0, "rgba(254, 249, 195, 0.45)");
  grad.addColorStop(0.45, "rgba(253, 224, 71, 0.18)");
  grad.addColorStop(1, "rgba(253, 224, 71, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const FOCUS_AURA_MAT = new THREE.SpriteMaterial({
  map: createSoftAuraTexture(),
  transparent: true,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});
function getOrbStyle(count: number, state: ClueState) {
  const baseColor = CLUE_COLORS[count] ?? 0xf97316;

  if (state === "ready") {
    return {
      color: 0xe0f2fe,
      emissive: 0x38bdf8,
      intensity: 0.72,
      opacity: 0.46,
    };
  }

  if (state === "overflagged") {
    return {
      color: 0xef4444,
      emissive: 0xdc2626,
      intensity: 0.6,
      opacity: 0.42,
    };
  }
  if (state === "resolved") {
    return {
      color: 0x475569,
      emissive: 0x000000,
      intensity: 0.0,
      opacity: 0.16,
    };
  }
  return {
    color: baseColor,
    emissive: baseColor,
    intensity: 0.22,
    opacity: 0.28,
  };
}

export type NeighborHighlight = "none" | "hover" | "focus" | "overlap";

const NEIGHBOR_RING_COLORS: Record<
  Exclude<NeighborHighlight, "none">,
  number
> = {
  hover: 0x2dd4bf, // Teal (hovered clue neighbor)
  focus: 0xfacc15, // Warm yellow-gold (focused neighbor)
  overlap: 0xa3e635, // Lime-emerald (both hovered & focused)
};

const HOVER_RING_GEO = new THREE.TorusGeometry(0.58, 0.014, 12, 64);
const HOVER_RING_MAT = new THREE.MeshBasicMaterial({
  color: 0x2dd4bf,
  transparent: true,
  opacity: 0.85,
  blending: THREE.AdditiveBlending,
  depthWrite: false,
});

export function createClueOrb(
  count: number,
  state: ClueState = "active",
): THREE.Group {
  const group = new THREE.Group();

  const cfg = getOrbStyle(count, state);
  const sphereMat = new THREE.MeshPhysicalMaterial({
    color: cfg.color,
    emissive: cfg.emissive,
    emissiveIntensity: cfg.intensity,
    roughness: 0.16,
    metalness: 0.08,
    clearcoat: 0.9,
    clearcoatRoughness: 0.12,
    transparent: true,
    opacity: cfg.opacity,
    depthWrite: true,
  });

  const sphere = new THREE.Mesh(ORB_GEO, sphereMat);
  sphere.name = "orb-shell";
  sphere.renderOrder = 1; // Draw the translucent glass sphere behind the coin
  sphere.userData.baseOpacity = cfg.opacity;
  group.add(sphere);

  const coin = new THREE.Group();
  coin.name = "orb-label";

  const rim = new THREE.Mesh(COIN_RIM_GEO, COIN_RIM_MAT);
  rim.renderOrder = 2;
  coin.add(rim);

  const faceMat = new THREE.MeshBasicMaterial({
    map: getBadgeTexture(count, state),
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });

  const frontFace = new THREE.Mesh(COIN_FACE_GEO, faceMat);
  frontFace.position.z = 0.018;
  frontFace.renderOrder = 2;
  coin.add(frontFace);

  const backFace = new THREE.Mesh(COIN_FACE_GEO, faceMat);
  backFace.position.z = -0.018;
  backFace.rotation.y = Math.PI;
  backFace.renderOrder = 2;
  coin.add(backFace);

  coin.userData.faceMat = faceMat;
  coin.position.set(0, 0, 0.54);
  group.add(coin);

  const halo = new THREE.Group();
  halo.name = "orb-halo";
  halo.visible = false;

  // Soft distance-readable ambient glow behind the focused orb
  const aura = new THREE.Sprite(FOCUS_AURA_MAT);
  aura.scale.setScalar(1.65);
  aura.renderOrder = 1;
  halo.add(aura);

  for (let i = 0; i < 3; i++) {
    const ringPivot = new THREE.Group();
    ringPivot.rotation.z = (i * Math.PI) / 3;

    const ringGroup = new THREE.Group();
    ringGroup.rotation.x = Math.PI * 0.34;

    const core = new THREE.Mesh(HALO_CORE_GEO, HALO_CORE_MAT);
    core.renderOrder = 2;
    ringGroup.add(core);

    const glow = new THREE.Mesh(HALO_GLOW_GEO, HALO_GLOW_MAT);
    glow.renderOrder = 2;
    ringGroup.add(glow);

    ringPivot.add(ringGroup);
    halo.add(ringPivot);
  }

  group.add(halo);

  const hoverHalo = new THREE.Group();
  hoverHalo.name = "orb-hover-halo";
  hoverHalo.visible = false;

  for (let i = 0; i < 3; i++) {
    const hoverPivot = new THREE.Group();
    const hoverRing = new THREE.Mesh(HOVER_RING_GEO, HOVER_RING_MAT);
    hoverRing.renderOrder = 3;
    hoverPivot.add(hoverRing);
    hoverHalo.add(hoverPivot);
  }

  group.add(hoverHalo);

  return group;
}

export function updateClueOrb(
  group: THREE.Group,
  count: number,
  state: ClueState,
): void {
  const sphere = group.getObjectByName("orb-shell") as THREE.Mesh | undefined;
  const coin = group.getObjectByName("orb-label") as THREE.Group | undefined;
  const faceMat = coin?.userData.faceMat as THREE.MeshBasicMaterial | undefined;
  if (faceMat) {
    faceMat.map = getBadgeTexture(count, state);
    faceMat.needsUpdate = true;
  }

  if (sphere) {
    const mat = sphere.material as THREE.MeshStandardMaterial;
    const cfg = getOrbStyle(count, state);
    mat.color.setHex(cfg.color);
    mat.emissive.setHex(cfg.emissive);
    mat.emissiveIntensity = cfg.intensity;
    mat.opacity = cfg.opacity;
    sphere.renderOrder = 2;
    sphere.userData.baseOpacity = cfg.opacity;
  }

  if (coin) {
    const faceMat = coin.userData.faceMat as THREE.MeshBasicMaterial;
    faceMat.map = getBadgeTexture(count, state);
    faceMat.needsUpdate = true;
    coin.renderOrder = 1;
  }
}

export function setClueOrbFocused(
  group: THREE.Group,
  isFocused: boolean,
  state: ClueState,
): void {
  const halo = group.getObjectByName("orb-halo");
  if (halo) halo.visible = isFocused;

  const shell = group.getObjectByName("orb-shell") as THREE.Mesh | undefined;
  if (shell) {
    const mat = shell.material as THREE.MeshStandardMaterial;
    mat.emissiveIntensity = isFocused
      ? 0.65
      : state === "overflagged"
        ? 0.55
        : state === "ready"
          ? 0.45
          : 0.22;
  }
}

export function setClueOrbNeighbor(
  group: THREE.Group,
  highlight: NeighborHighlight,
): void {
  const ring = group.getObjectByName("orb-neighbor-ring") as
    | THREE.Mesh
    | undefined;
  if (!ring) return;

  if (highlight === "none") {
    ring.visible = false;
    return;
  }

  ring.visible = true;
  const mat = ring.material as THREE.MeshBasicMaterial;
  mat.color.setHex(NEIGHBOR_RING_COLORS[highlight]);
}

export type OrbHighlight =
  | "none"
  | "hover"
  | "focusNeighbor"
  | "overlap"
  | "focused"
  | "hintSource"
  | "hoveredOrb";

export function setClueOrbHighlight(
  group: THREE.Group,
  highlight: OrbHighlight,
  state: ClueState,
): void {
  const halo = group.getObjectByName("orb-halo");
  if (halo) {
    halo.visible = highlight === "focused";
  }

  const hoverHalo = group.getObjectByName("orb-hover-halo");
  if (hoverHalo) {
    hoverHalo.visible = highlight === "hoveredOrb";
  }

  const shell = group.getObjectByName("orb-shell") as THREE.Mesh | undefined;
  if (shell) {
    const mat = shell.material as THREE.MeshPhysicalMaterial;
    if (highlight === "hoveredOrb") {
      mat.emissiveIntensity = 0.88;
    } else if (highlight === "focused") {
      mat.emissiveIntensity = 0.65;
    } else if (highlight === "hintSource") {
      mat.emissiveIntensity = 0.78;
    } else if (
      highlight === "hover" ||
      highlight === "focusNeighbor" ||
      highlight === "overlap"
    ) {
      mat.emissiveIntensity = 0.45;
    } else {
      mat.emissiveIntensity =
        state === "overflagged" ? 0.55 : state === "ready" ? 0.72 : 0.22;
    }
  }
}
