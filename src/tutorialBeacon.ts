import * as THREE from "three";

export class TutorialBeacon {
  public readonly group = new THREE.Group();
  private boxFrame: THREE.LineSegments;
  private ringMesh: THREE.Mesh;

  constructor() {
    this.group.visible = false;

    const boxGeo = new THREE.BoxGeometry(1.18, 1.18, 1.18);
    const edges = new THREE.EdgesGeometry(boxGeo);
    const boxMat = new THREE.LineBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.95,
    });
    this.boxFrame = new THREE.LineSegments(edges, boxMat);
    this.boxFrame.renderOrder = 4;
    this.group.add(this.boxFrame);

    const ringGeo = new THREE.RingGeometry(0.68, 0.84, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xfacc15,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.ringMesh = new THREE.Mesh(ringGeo, ringMat);
    this.ringMesh.renderOrder = 4;
    this.group.add(this.ringMesh);
  }

  public showAt(worldPos: THREE.Vector3): void {
    this.group.position.copy(worldPos);
    this.group.visible = true;
  }

  public hide(): void {
    this.group.visible = false;
  }

  public update(now: number, camera: THREE.Camera): void {
    if (!this.group.visible) return;

    const pulse = 1 + Math.sin(now * 0.0065) * 0.075;
    this.boxFrame.scale.setScalar(pulse);

    this.ringMesh.quaternion.copy(camera.quaternion);
    const ringPulse = 1 + Math.sin(now * 0.0065 - 0.6) * 0.14;
    this.ringMesh.scale.setScalar(ringPulse);

    const ringMat = this.ringMesh.material as THREE.MeshBasicMaterial;
    ringMat.opacity = 0.35 + (Math.sin(now * 0.0065) * 0.5 + 0.5) * 0.35;
  }
}
