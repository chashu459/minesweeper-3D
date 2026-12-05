import * as THREE from 'three';

export class TutorialBeacon {
  public readonly group = new THREE.Group();
  private box: THREE.LineSegments;
  private ring: THREE.Line;
  private ringMat: THREE.LineBasicMaterial;

  constructor() {
    const boxMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
      depthTest: false,
    });
    this.ringMat = boxMat.clone();

    const boxEdges = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.06, 1.06, 1.06));
    this.box = new THREE.LineSegments(boxEdges, boxMat);
    this.group.add(this.box);

    const ringPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 32; i++) {
      const theta = (i / 32) * Math.PI * 2;
      ringPts.push(new THREE.Vector3(Math.cos(theta) * 0.45, Math.sin(theta) * 0.45, 0));
    }
    this.ring = new THREE.Line(new THREE.BufferGeometry().setFromPoints(ringPts), this.ringMat);
    this.group.add(this.ring);

    this.group.visible = false;
  }

  public setPosition(pos: THREE.Vector3 | null): void {
    if (!pos) {
      this.group.visible = false;
      return;
    }
    this.group.position.copy(pos);
    this.group.visible = true;
  }

  public update(now: number, cameraQuaternion: THREE.Quaternion): void {
    if (!this.group.visible) return;

    const t = (now * 0.0025) % 1;
    this.box.scale.setScalar(1 + Math.sin(now * 0.007) * 0.06);

    this.ring.quaternion.copy(cameraQuaternion);
    this.ring.scale.setScalar(0.7 + t * 0.85);
    this.ringMat.opacity = (1 - t) * 0.9;
  }
}
