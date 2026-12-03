import * as THREE from './vendor/three.module.min.js';
import { createBottle, releaseBottle } from './bottle-models.js';
import { createGalleryArchitecture, createStudioLights, createStudioEnvironment } from './gallery-fixture.js';

const ease = (t) => t * t * (3 - 2 * t);
const mix = THREE.MathUtils.lerp;

export function createCellarScene(canvas, layout, onLost) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: 'high-performance',
    alpha: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1;
  renderer.autoClear = false;
  const room = new THREE.Scene(),
    front = new THREE.Scene();
  const environment = createStudioEnvironment(renderer);
  room.environment = front.environment = environment.texture;
  room.background = new THREE.Color(0x11141b);
  const backdrop = createGalleryArchitecture(),
    roomRig = createStudioLights(),
    heroRig = createStudioLights(true);
  room.add(backdrop, roomRig);
  front.add(heroRig);
  const accent = new THREE.SpotLight(0xffedcf, 17, 11, 0.46, 0.86, 2);
  const aimPoint = new THREE.Object3D();
  const litPosition = new THREE.Vector3(),
    desiredPosition = new THREE.Vector3();
  accent.target = aimPoint;
  room.add(accent, aimPoint);
  const overlay = new THREE.Scene(),
    ortho = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const shade = new THREE.MeshBasicMaterial({
    color: 0x11141a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const screen = new THREE.PlaneGeometry(2, 2);
  overlay.add(new THREE.Mesh(screen, shade));
  // A soft exposure falloff around the key light keeps the neighboring labels visible.
  const falloff = new THREE.ShaderMaterial({
    uniforms: { width: { value: 0.15 } },
    vertexShader: `
      varying float screenX;
      void main() { screenX = uv.x; gl_Position = vec4(position.xy, 0., 1.); }
    `,
    fragmentShader: `
      uniform float width;
      varying float screenX;
      void main() {
        float distance = (screenX - 0.5) / width;
        float shade = 0.52 * (1.0 - exp(-distance * distance));
        gl_FragColor = vec4(0.065, 0.075, 0.079, shade);
      }
    `,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    toneMapped: false,
  });
  const exposure = new THREE.Scene();
  exposure.add(new THREE.Mesh(screen, falloff));
  const records = new Map(),
    reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let active = null,
    pull = 0,
    target = 0,
    frame = 0,
    last = 0,
    lost = false;
  let pointerX = 0,
    pointerY = 0,
    lightX = 0,
    lightY = 0,
    travel = 0,
    hasFocus = false,
    initializedFocus = false;
  function invalidate() {
    if (!lost && !frame) frame = requestAnimationFrame(draw);
  }
  THREE.DefaultLoadingManager.onProgress = invalidate;
  function position(mesh, source, destination = source, t = 0, lift = 0) {
    const scale = mix(source.scale, destination.scale, t);
    mesh.position.set(
      mix(source.x, destination.x, t),
      mix(source.y, destination.y, t) + 1.225 * scale + lift,
      mix(source.z, destination.z, t) + lift * 0.6
    );
    mesh.scale.setScalar(scale);
    mesh.rotation.set(0, mix(source.yaw, destination.yaw, t), mix(source.tilt, destination.tilt, t));
  }
  function putBack() {
    if (!active) return;
    if (active.inRow) {
      room.add(active.bottle);
      position(active.bottle, active.slot);
    } else {
      front.remove(active.bottle);
      releaseBottle(active.bottle);
      records.delete(active.id);
    }
    active = null;
  }
  function draw(time) {
    frame = 0;
    if (lost) return;
    const dt = Math.min(64, time - (last || time - 16));
    last = time;
    if (pull !== target) {
      const d = reduced.matches ? 1 : dt / (target ? 660 : 420);
      pull = target ? Math.min(1, pull + d) : Math.max(0, pull - d);
    }
    const adjust = reduced.matches ? 1 : 1 - Math.exp(-dt / 105);
    lightX = mix(lightX, pointerX, adjust);
    lightY = mix(lightY, pointerY, adjust);
    roomRig.userData.setAim(lightX, lightY, travel);
    heroRig.userData.setAim(lightX * 0.6, lightY * 0.5, pull * 0.6);
    backdrop.userData.setAim(lightX, lightY, travel);
    accent.visible = hasFocus;
    if (hasFocus) {
      if (!initializedFocus) litPosition.copy(desiredPosition);
      else litPosition.lerp(desiredPosition, adjust);
      initializedFocus = true;
      accent.position.set(litPosition.x - 1.25 + lightX * 0.4, litPosition.y + 3.55, litPosition.z + 2.8);
      aimPoint.position.set(litPosition.x, litPosition.y + 1.27, litPosition.z);
    }
    if (active) {
      const hero = layout.hero(),
        progress = ease(pull),
        lift = Math.sin(Math.PI * pull) * 0.22;
      position(active.bottle, active.slot, hero, progress, lift);
      if (!target && !pull) putBack();
    }
    renderer.clear(true, true, true);
    renderer.render(room, layout.camera);
    if (hasFocus && pull < 1) renderer.render(exposure, ortho);
    if (active) {
      renderer.clearDepth();
      shade.opacity = 0.94 * ease(pull);
      renderer.render(overlay, ortho);
      renderer.clearDepth();
      renderer.render(front, layout.camera);
    }
    canvas.dataset.rendered = 'true';
    const movingLight = hasFocus && litPosition.distanceToSquared(desiredPosition) > 0.0001;
    if (pull !== target || movingLight || Math.abs(lightX - pointerX) + Math.abs(lightY - pointerY) > 0.004)
      invalidate();
    else last = 0;
  }
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      lost = true;
      cancelAnimationFrame(frame);
      for (const record of records.values()) releaseBottle(record.bottle);
      records.clear();
      onLost();
    },
    { once: true }
  );
  return {
    resize() {
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, layout.mobile ? 1.55 : 1.8));
      renderer.setSize(layout.width, layout.height, false);
      falloff.uniforms.width.value = THREE.MathUtils.clamp(
        (layout.stride * 1.28) / layout.width,
        0.076,
        0.44
      );
      invalidate();
    },
    place(slots, cursor, progress) {
      travel = progress;
      const keep = new Set();
      desiredPosition.set(0, 0, 0);
      hasFocus = slots.length > 0;
      for (const slot of slots) {
        const id = slot.wine.id;
        keep.add(id);
        let record = records.get(id);
        if (!record) {
          const bottle = createBottle(slot.wine, invalidate);
          room.add(bottle);
          record = { id, bottle };
          records.set(id, record);
        }
        record.slot = slot;
        record.inRow = true;
        const weight = Math.max(0, 1 - Math.abs(slot.logical - cursor));
        desiredPosition.x += weight * slot.x;
        desiredPosition.y += weight * slot.y;
        desiredPosition.z += weight * slot.z;
        if (record !== active) position(record.bottle, slot);
      }
      for (const [id, record] of records) {
        if (keep.has(id)) continue;
        record.inRow = false;
        if (record === active) continue;
        room.remove(record.bottle);
        releaseBottle(record.bottle);
        records.delete(id);
      }
      invalidate();
    },
    aim(x, y) {
      if (reduced.matches) return;
      pointerX = x;
      pointerY = y;
      invalidate();
    },
    select(id) {
      if (!id) {
        target = 0;
        invalidate();
        return;
      }
      const record = records.get(id);
      if (!record) return;
      if (active !== record) {
        putBack();
        active = record;
        front.add(record.bottle);
        pull = 0;
      }
      target = 1;
      invalidate();
    },
  };
}
