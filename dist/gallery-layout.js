import { PerspectiveCamera, Vector3 } from './vendor/three.module.min.js';

const bottleHeight = 2.45;
const frontDepth = 1.18;
const frontScale = 1.12;
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));

export class GalleryLayout {
  constructor() {
    this.camera = new PerspectiveCamera(26, 1, 0.1, 96);
    this.probe = new Vector3();
    this.resize(1000, 460, false);
  }

  resize(width, height, mobile) {
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);
    this.mobile = mobile;
    const camera = this.camera;
    camera.position.set(0, 1.32, 8.65);
    camera.lookAt(0, 1.32, 0);
    camera.aspect = this.width / this.height;
    // Frame the glass and its caption together, including on short screens.
    const captionSpace = mobile ? 137 : 133;
    const headroom = clamp(this.height * 0.05, 17, 48);
    const frontHeight = Math.max(
      45,
      Math.min(this.height * 0.78, this.height - captionSpace - headroom, this.width * (mobile ? 1.31 : 0.78))
    );
    this.focal = (frontHeight * (camera.position.z - frontDepth)) / (bottleHeight * frontScale);
    camera.fov = (360 / Math.PI) * Math.atan(this.height / (2 * this.focal));
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    this.baseline =
      frontHeight + headroom + Math.max(0, this.height - frontHeight - headroom - captionSpace) * 0.5;
    this.stepBack = mobile ? Math.min(91, frontHeight * 0.22) : Math.min(62, frontHeight * 0.12);
    this.stride = this.width / (mobile ? 2.67 : clamp(this.width / 221, 3.85, 5.9));
  }

  unitAt(z) {
    return this.focal / (this.camera.position.z - z);
  }

  project(x, y, z) {
    const p = this.probe.set(x, y, z).project(this.camera);
    return { x: ((p.x + 1) * this.width) / 2, y: ((1 - p.y) * this.height) / 2 };
  }

  screenX(distance) {
    const n = Math.abs(distance);
    const span = 0.88 * n + 0.12 * 2.6 * (1 - Math.exp(-n / 2.6));
    return this.width / 2 + Math.sign(distance) * span * this.stride;
  }

  slots(wines, cursor) {
    const out = [];
    // End padding lets the very first and last real bottle reach center.
    // Nine slots is the hard ceiling even on ultra-wide displays.
    const first = Math.max(0, Math.ceil(cursor - 4));
    const last = Math.min(wines.length - 1, Math.floor(cursor + 4));
    for (let logical = first; logical <= last; logical++) {
      const distance = logical - cursor;
      const xScreen = this.screenX(distance);
      const strength = Math.exp(-1.52 * distance * distance);
      const recession = Math.sqrt(distance * distance + 0.16) - 0.4;
      const z = frontDepth * strength - 0.32 * recession;
      const scale = 0.91 - 0.066 * (1 - Math.exp(-recession)) + (frontScale - 0.91) * strength;
      const unit = this.unitAt(z);
      const pixels = bottleHeight * scale * unit;
      const gap = Math.min(this.screenX(distance + 1) - xScreen, xScreen - this.screenX(distance - 1));
      const width = gap * 0.96;
      if (xScreen + width / 2 <= 0 || xScreen - width / 2 >= this.width) continue;

      const base = this.baseline - this.stepBack * (1 - strength);
      const x = (xScreen - this.width / 2) / unit;
      const y = this.camera.position.y + (this.height / 2 - base) / unit;
      const tilt = 0.067 * strength;
      const yaw = 0.68 * Math.atan2(-x, this.camera.position.z - z) - 0.04 * strength;
      // Project the rotated endpoints around the same central pivot as the model.
      const half = (bottleHeight * scale) / 2;
      const dx = -half * Math.sin(tilt) * Math.cos(yaw),
        dy = half * Math.cos(tilt),
        dz = half * Math.sin(tilt) * Math.sin(yaw);
      const cap = this.project(x + dx, y + half + dy, z + dz);
      const bottom = this.project(x - dx, y + half - dy, z - dz);
      out.push({
        logical,
        wine: wines[logical],
        x,
        y,
        z,
        scale,
        tilt,
        yaw,
        xScreen,
        cap,
        bottom,
        pixels,
        width,
        strength,
      });
    }
    return out;
  }

  hero() {
    const z = frontDepth + 0.22,
      unit = this.unitAt(z);
    const height = Math.min(
      this.height * (this.mobile ? 0.76 : 0.86),
      (this.width * (this.mobile ? 0.39 : 0.4)) / 0.39
    );
    const x = (this.width * (this.mobile ? 0.235 : 0.275) - this.width / 2) / unit;
    const heel = this.height * (this.mobile ? 0.53 : 0.5) + height / 2;
    const y = this.camera.position.y + (this.height / 2 - heel) / unit;
    return {
      x,
      y,
      z,
      scale: height / (unit * bottleHeight),
      yaw: 0.96 * Math.atan2(-x, this.camera.position.z - z),
      tilt: 0,
    };
  }
}
