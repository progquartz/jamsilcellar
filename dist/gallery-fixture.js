import * as THREE from './vendor/three.module.min.js';

const clamp = THREE.MathUtils.clamp;
const normalized = value => clamp(Number.isFinite(value) ? value : 0, -1, 1);

// The graduated photographic backing fills the lens at every camera angle.
// All shapes are diffuse illumination; it has no horizon or spatial geometry.
export function createGalleryArchitecture() {
  const group = new THREE.Group();
  group.name = 'Seamless photographic backdrop';
  const material = new THREE.ShaderMaterial({
    name: 'Graduated graphite and midnight blue',
    uniforms: {
      aim: { value: new THREE.Vector3() },
      aspect: { value: 2.2 },
    },
    vertexShader: `
      varying vec2 studioUv;
      void main() {
        studioUv = uv;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 aim;
      uniform float aspect;
      varying vec2 studioUv;

      float pool(vec2 point, vec2 center, vec2 radius) {
        vec2 d = (point - center) / radius;
        return exp(-dot(d, d));
      }

      vec3 displayToLinear(vec3 c) {
        return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
      }

      void main() {
        vec2 p = studioUv;
        float portrait = 1.0 - smoothstep(0.85, 1.75, aspect);
        vec2 offset = vec2(aim.x * 0.018 + aim.z * 0.012, aim.y * 0.012);
        vec2 q = p - offset;

        float body = pool(q, vec2(0.48, 0.48), vec2(0.72, 0.65));
        float warm = pool(q, vec2(0.29 + 0.05 * portrait, 0.62), vec2(0.36, 0.47));
        float cool = pool(q, vec2(0.80, 0.58), vec2(0.34 + 0.08 * portrait, 0.51));
        vec3 display = vec3(0.108, 0.122, 0.130);
        display += vec3(0.055, 0.058, 0.059) * body;
        display += vec3(0.043, 0.034, 0.019) * warm;
        display += vec3(0.015, 0.027, 0.036) * cool;

        // Fixed subpixel grain prevents banding in the long dark gradients.
        float grain = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5;
        display += grain * (0.95 / 255.0);
        gl_FragColor = vec4(displayToLinear(display), 1.0);
        #include <colorspace_fragment>
      }
    `,
    depthTest: false,
    depthWrite: false,
    toneMapped: false,
  });
  const geometry = new THREE.PlaneGeometry(2, 2);
  const backdrop = new THREE.Mesh(geometry, material);
  backdrop.name = 'Infinite studio backing';
  backdrop.frustumCulled = false;
  backdrop.renderOrder = -10000;
  backdrop.raycast = () => {};
  backdrop.onBeforeRender = (_renderer, _scene, camera) => {
    material.uniforms.aspect.value = camera.aspect || 1;
  };
  group.add(backdrop);
  group.userData.setAim = (x = 0, y = 0, travel = 0) => {
    material.uniforms.aim.value.set(normalized(x), normalized(y), normalized(travel));
  };
  group.userData.dispose = () => {
    geometry.dispose();
    material.dispose();
  };
  return group;
}

// Asymmetric exposure leaves the printed wrapper readable while separating both
// sides of dark glass. The broad front spot falls away naturally down the row.
export function createStudioLights(foreground = false) {
  const group = new THREE.Group();
  group.name = foreground ? 'Hero photography lights' : 'Collection photography lights';

  const sky = new THREE.HemisphereLight(0xe2e8ef, 0x3c3841, foreground ? 0.53 : 0.40);
  sky.name = 'Diffused ceiling bounce';
  const key = new THREE.DirectionalLight(0xffe7c9, foreground ? 2.44 : 2.08);
  key.name = 'Large warm key';
  const edge = new THREE.DirectionalLight(0xc1dfff, foreground ? 3.15 : 2.65);
  edge.name = 'Cold rear strip';
  const rim = new THREE.DirectionalLight(0xeddbc7, foreground ? 0.93 : 0.75);
  rim.name = 'Silver shoulder kicker';
  const front = new THREE.SpotLight(0xecf0ff, foreground ? 29 : 21, 25, 0.78, 0.93, 2);
  front.name = 'Soft frontal book light';
  group.add(sky, key, key.target, edge, edge.target, rim, rim.target, front, front.target);

  group.userData.setAim = (x = 0, y = 0, travel = 0) => {
    const side = normalized(x), height = normalized(y), move = normalized(travel);
    key.position.set(-5.7 + 0.94 * side + 0.35 * move, 4.5 + 0.65 * height, 4.25 - 0.35 * side);
    key.target.position.set(0, 1.05, -0.6);
    edge.position.set(4.8 + 0.64 * side, 3.45 + 0.55 * height, -3.7 - 0.40 * move);
    edge.target.position.set(-0.15, 1.12, -0.7);
    rim.position.set(-3.4 + 0.35 * side, 2.15 + 0.2 * height, -4.8);
    rim.target.position.set(0.15, 0.82, -0.5);
    front.position.set(-0.95 + 0.76 * side + 0.22 * move, 2.70 + 0.32 * height, 5.6);
    front.target.position.set(-0.8 + 0.32 * side, 1.04, -0.35);
  };
  group.userData.setAim();
  return group;
}

// These diffusion frames live in the reflection environment, outside the picture.
// The dark spaces between them are the negative fill visible around curved glass.
export function createStudioEnvironment(renderer) {
  const width = 256, height = 128;
  const panels = [
    // Azimuth, elevation, angular half-width and half-height, tilt, linear RGB.
    [ 2.48, 0.25, 0.205, 0.69, -0.13, 9.4, 7.9, 6.3],
    [ 0.65, 0.11, 0.070, 0.70,  0.04, 6.2, 7.6, 9.1],
    [-0.70, 0.22, 0.140, 0.62, -0.11, 4.3, 6.0, 8.2],
    [-2.58, 0.25, 0.110, 0.54,  0.08, 4.0, 2.7, 1.7],
    [ 1.55, 1.18, 0.565, 0.14, -0.02, 5.6, 5.4, 5.1],
    [ 2.30,-0.43, 0.280, 0.07,  0.02, 0.9, 0.8, 0.7],
  ];
  const pixels = new Float32Array(width * height * 4);
  for (let y = 0; y < height; y++) {
    const elevation = ((y + 0.5) / height - 0.5) * Math.PI;
    const ceiling = 0.024 + 0.073 * Math.max(0, Math.sin(elevation));
    for (let x = 0; x < width; x++) {
      const azimuth = ((x + 0.5) / width - 0.5) * Math.PI * 2;
      let r = 0.88 * ceiling, g = ceiling, b = 1.17 * ceiling;
      for (const [a, e, w, h, tilt, pr, pg, pb] of panels) {
        const angle = azimuth - a - tilt * (elevation - e);
        const wrapped = angle - 2 * Math.PI * Math.round(angle / (2 * Math.PI));
        const dx = wrapped / w, dy = (elevation - e) / h;
        const d2 = dx * dx, e2 = dy * dy;
        const shape = d2 * d2 + e2 * e2;
        if (shape > 12) continue;
        const radiance = Math.exp(-shape);
        r += pr * radiance;
        g += pg * radiance;
        b += pb * radiance;
      }
      const i = 4 * (y * width + x);
      pixels[i] = r; pixels[i + 1] = g; pixels[i + 2] = b; pixels[i + 3] = 1;
    }
  }
  const source = new THREE.DataTexture(pixels, width, height, THREE.RGBAFormat, THREE.FloatType);
  source.mapping = THREE.EquirectangularReflectionMapping;
  source.needsUpdate = true;
  const generator = new THREE.PMREMGenerator(renderer);
  const target = generator.fromEquirectangular(source);
  target.texture.name = 'Photographic softboxes and negative fill';
  source.dispose();
  generator.dispose();
  return target;
}
