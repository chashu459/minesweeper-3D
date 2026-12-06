import * as THREE from "three";

interface ScaleTween {
  target: THREE.Object3D;
  fromScale: number;
  toScale: number;
  elapsed: number;
  duration: number;
  delay: number;
  hideOnComplete?: boolean;
  overshoot?: boolean;
}

interface CellAssembly {
  mesh: THREE.Mesh;
  frame: THREE.LineSegments;
  targetPos: THREE.Vector3;
  startPos: THREE.Vector3;
  delay: number;
}

interface BoardEntrance {
  group: THREE.Group;
  cells: CellAssembly[];
  elapsed: number;
  duration: number;
  cellDuration: number;
  startRotX: number;
  startRotY: number;
  startRotZ: number;
}

export interface AnimatableBoard {
  orbs: Iterable<THREE.Group>;
  flags: Iterable<THREE.Group>;
}

export class AnimationManager {
  private tweens = new Map<string, ScaleTween>();
  private entrance: BoardEntrance | null = null;

  public has(id: string): boolean {
    return this.tweens.has(id);
  }

  public clear(): void {
    this.tweens.clear();
    this.finishEntrance();
  }

  public startEntrance(
    group: THREE.Group,
    cubeMeshes: THREE.Mesh[][][],
    wireframeMeshes: THREE.LineSegments[][][],
    duration = 2.05,
  ): void {
    const startRotX = 0.65;
    const startRotY = -Math.PI * 1.15;
    const startRotZ = 0.25;

    group.scale.setScalar(0.35);
    group.rotation.set(startRotX, startRotY, startRotZ);

    const size = cubeMeshes.length;
    const cells: CellAssembly[] = [];

    for (let x = 0; x < size; x++) {
      for (let y = 0; y < size; y++) {
        for (let z = 0; z < size; z++) {
          const mesh = cubeMeshes[x][y][z];
          const frame = wireframeMeshes[x][y][z];
          const targetPos = mesh.position.clone();

          // Explode each cube outward from (0,0,0) so the player sees inside all 3D layers
          const startPos = targetPos.clone().multiplyScalar(2.15);
          mesh.position.copy(startPos);
          frame.position.copy(startPos);
          mesh.scale.setScalar(0.01);

          // Diagonal corner-to-corner wave delay across X, Y, Z
          const diagProgress = (x + y + z) / Math.max(1, (size - 1) * 3);
          const delay = diagProgress * 0.38;

          cells.push({ mesh, frame, targetPos, startPos, delay });
        }
      }
    }

    this.entrance = {
      group,
      cells,
      elapsed: 0,
      duration,
      cellDuration: 0.55,
      startRotX,
      startRotY,
      startRotZ,
    };
  }

  public finishEntrance(): void {
    if (!this.entrance) return;

    this.entrance.group.scale.setScalar(1);
    this.entrance.group.rotation.set(0, 0, 0);

    for (const c of this.entrance.cells) {
      c.mesh.position.copy(c.targetPos);
      c.frame.position.copy(c.targetPos);
      c.mesh.scale.setScalar(1);
    }

    this.entrance = null;
  }

  public queue(
    id: string,
    target: THREE.Object3D,
    fromScale: number,
    toScale: number,
    duration: number,
    delay = 0,
    options?: { hideOnComplete?: boolean; overshoot?: boolean },
  ): void {
    target.visible = true;
    target.scale.setScalar(fromScale);
    this.tweens.set(id, {
      target,
      fromScale,
      toScale,
      elapsed: 0,
      duration,
      delay,
      hideOnComplete: options?.hideOnComplete,
      overshoot: options?.overshoot,
    });
  }

  public update(
    dt: number,
    now: number,
    camera: THREE.Camera,
    board: AnimatableBoard,
  ): void {
    // 1. Update volumetric exploded-cube assembly + 3D spin
    if (this.entrance) {
      this.entrance.elapsed += dt;
      const rawT = Math.min(this.entrance.elapsed / this.entrance.duration, 1);
      const groupEase = 1 - Math.pow(1 - rawT, 4);

      this.entrance.group.scale.setScalar(0.35 + 0.65 * groupEase);
      this.entrance.group.rotation.x =
        this.entrance.startRotX * (1 - groupEase);
      this.entrance.group.rotation.y =
        this.entrance.startRotY * (1 - groupEase);
      this.entrance.group.rotation.z =
        this.entrance.startRotZ * (1 - groupEase);

      for (const c of this.entrance.cells) {
        const localTime = Math.max(0, this.entrance.elapsed - c.delay);
        const t = Math.min(localTime / this.entrance.cellDuration, 1);

        // Smooth cubic ease-out for position assembly, slight back-overshoot for scale pop
        const posEase = 1 - Math.pow(1 - t, 3);
        const c1 = 1.4;
        const c3 = c1 + 1;
        const scaleEase =
          t === 0 ? 0 : 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);

        c.mesh.position.lerpVectors(c.startPos, c.targetPos, posEase);
        c.frame.position.copy(c.mesh.position);
        c.mesh.scale.setScalar(Math.max(0.01, scaleEase));
      }

      if (rawT >= 1) {
        this.finishEntrance();
      }
    }

    // 2. Update individual cell & badge scale tweens
    for (const [id, tween] of this.tweens.entries()) {
      if (tween.delay > 0) {
        tween.delay -= dt;
        continue;
      }

      tween.elapsed += dt;
      const t = Math.min(tween.elapsed / tween.duration, 1);

      let eased: number;
      if (tween.overshoot) {
        const c1 = 1.70158;
        const c3 = c1 + 1;
        eased = 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
      } else {
        eased = 1 - Math.pow(1 - t, 3);
      }

      const scale = tween.fromScale + (tween.toScale - tween.fromScale) * eased;
      tween.target.scale.setScalar(Math.max(0.001, scale));

      if (t >= 1) {
        if (tween.hideOnComplete) {
          tween.target.visible = false;
        }
        tween.target.scale.setScalar(tween.toScale);
        this.tweens.delete(id);
      }
    }

    this.updateOrbs(board.orbs, camera, dt, now);
    this.updateFlags(board.flags, now);
  }

  private updateOrbs(
    orbs: Iterable<THREE.Group>,
    camera: THREE.Camera,
    dt: number,
    now: number,
  ): void {
    const posLerp = 1 - Math.exp(-dt * 3.2);
    const baseRotSlerp = 1 - Math.exp(-dt * 4.2);
    const focusedRotSlerp = 1 - Math.exp(-dt * 7.5);
    const desiredOffset = new THREE.Vector3();

    for (const orb of orbs) {
      if (!orb.visible) continue;

      const { x, y, z, state, targetScale } = orb.userData;
      const phase = x * 1.7 + y * 2.3 + z * 3.1;

      const halo = orb.getObjectByName("orb-halo");
      const isFocused = halo?.visible ?? false;

      const hoverHalo = orb.getObjectByName("orb-hover-halo");
      const isHoveredOrb = hoverHalo?.visible ?? false;

      // 1. Focused orb: 3 independent golden atomic rings with calm precession & out-of-phase breathing
      if (halo && isFocused) {
        halo.rotation.set(0, 0, 0);

        let ringIndex = 0;
        for (const child of halo.children) {
          if (!(child instanceof THREE.Group)) continue;
          const i = ringIndex++;
          const baseZ = (i * Math.PI) / 3;
          const ringPhase = i * 2.094;

          child.rotation.z = baseZ + Math.sin(now * 0.00055 + ringPhase) * 0.35;
          child.rotation.y =
            now * (0.0007 + i * 0.0002) * (i % 2 === 0 ? 1 : -1);

          const breathe = 1 + Math.sin(now * 0.0026 + i * 1.1) * 0.055;
          child.scale.setScalar(breathe);

          const ring = child.children[0];
          if (ring) {
            ring.rotation.x =
              Math.PI * 0.34 + Math.cos(now * 0.00065 + ringPhase) * 0.26;
            ring.rotation.z = now * (0.00095 + i * 0.00025);
          }
        }
      }

      // 1b. Hovered/inspected orb: 3 thin seafoam-cyan rings orbiting gently on off-axis planes
      if (hoverHalo && isHoveredOrb) {
        hoverHalo.rotation.set(
          0.32 + Math.sin(now * 0.00045 + phase) * 0.14,
          now * 0.0005 + phase,
          0.44 + Math.cos(now * 0.0004 + phase) * 0.15,
        );

        let ringIndex = 0;
        for (const child of hoverHalo.children) {
          if (!(child instanceof THREE.Group)) continue;
          const i = ringIndex++;
          const baseZ = (i * Math.PI) / 3;
          const ringPhase = i * 2.094;

          child.rotation.z = baseZ + Math.sin(now * 0.0006 + ringPhase) * 0.35;
          child.rotation.y =
            now * (0.00075 + i * 0.0002) * (i % 2 === 0 ? 1 : -1);

          const breathe = 1 + Math.sin(now * 0.0028 + i * 1.1) * 0.05;
          child.scale.setScalar(breathe);

          const ring = child.children[0];
          if (ring) {
            ring.rotation.x =
              Math.PI * 0.35 + Math.cos(now * 0.0007 + ringPhase) * 0.25;
            ring.rotation.z = now * (0.001 + i * 0.00025);
          }
        }
      }

      // 2. Ready-to-chord clue: gentle breathing pulse & inner glow shimmer
      if (
        state === "ready" &&
        typeof targetScale === "number" &&
        targetScale > 0 &&
        !this.has(`orb-${x},${y},${z}`)
      ) {
        const pulse = Math.sin(now * 0.0045 + phase);
        orb.scale.setScalar(targetScale * (1 + pulse * 0.055));

        const shell = orb.getObjectByName("orb-shell") as
          | THREE.Mesh
          | undefined;
        if (shell && !isFocused && !isHoveredOrb) {
          const mat = shell.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = 0.72 + pulse * 0.22;
        }
      }

      // 3. Exterior coin: smooth rotational slerp + buoyant drift projected onto shell radius 0.54
      const coin = orb.getObjectByName("orb-label");
      if (coin) {
        coin.quaternion.slerp(
          camera.quaternion,
          isFocused || isHoveredOrb ? focusedRotSlerp : baseRotSlerp,
        );

        const bobY = Math.sin(now * 0.0028 + phase) * 0.04;
        const bobX = Math.cos(now * 0.0021 + phase) * 0.022;

        desiredOffset
          .subVectors(camera.position, orb.position)
          .normalize()
          .multiplyScalar(0.54);
        desiredOffset.x += bobX;
        desiredOffset.y += bobY;

        coin.position.lerp(desiredOffset, posLerp);
        if (coin.position.lengthSq() > 0.0001) {
          coin.position.normalize().multiplyScalar(0.54);
        }
      }
    }
  }

  private updateFlags(flags: Iterable<THREE.Group>, now: number): void {
    for (const flag of flags) {
      if (!flag.visible) continue;
      const { x, y, z } = flag.userData;
      const phase = x * 1.9 + y * 2.7 + z * 3.3;

      const core = flag.getObjectByName("flag-crystal");
      if (core) {
        core.rotation.y = now * 0.00032 + phase;
        core.rotation.x = Math.sin(now * 0.00045 + phase) * 0.25;
        const corePulse = 1 + Math.sin(now * 0.0032 + phase) * 0.1;
        core.scale.setScalar(corePulse);
      }

      const ringsGroup = flag.getObjectByName("flag-rings");
      if (ringsGroup) {
        const count = ringsGroup.children.length;
        ringsGroup.children.forEach((pivot, i) => {
          const baseZ = (i * Math.PI) / count;
          const ringPhase = phase + (i * Math.PI * 2) / count;

          // Keep the deep telescoping sweep while slowing down the orbital rotation speed
          const pulse = 0.88 + Math.sin(now * 0.0032 + ringPhase) * 0.26;
          pivot.scale.setScalar(pulse);

          pivot.rotation.z = baseZ + Math.sin(now * 0.0003 + ringPhase) * 0.35;
          pivot.rotation.y =
            now * (0.00028 + i * 0.00008) * (i % 2 === 0 ? 1 : -1);

          const holder = pivot.children[0];
          if (holder) {
            const baseTilt = Math.PI * (0.28 + (i % 2) * 0.14);
            holder.rotation.x =
              baseTilt + Math.cos(now * 0.00035 + ringPhase) * 0.25;
            holder.rotation.z = now * (0.0004 + i * 0.0001);
          }
        });
      }
    }
  }
}
