import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { blackholeVertexShader, blackholeFragmentShader } from './shaders/blackhole.glsl.js';
import { CinematicShader } from './shaders/cinematic.glsl.js';

// --- 生成 256x256 无缝循环噪声纹理，大幅加速光线步进 ---
function createTileableNoiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4);
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < size * size; i++) {
    const v = Math.floor(rand() * 255);
    data[i * 4 + 0] = v;
    data[i * 4 + 1] = Math.floor(rand() * 255);
    data[i * 4 + 2] = Math.floor(rand() * 255);
    data[i * 4 + 3] = 255;
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// --- 默认参数与机位预设 ---
const DEFAULTS = {
  spin: 1.0,
  doppler: 0.65,
  gravity: 1.0,
  disk: 1.15,
  bloom: 0.85,
  autoOrbit: true,
};

const PRESETS = {
  classic: {
    pos: new THREE.Vector3(1.6, 2.25, 14.8),
    roll: -0.14, // 经典《星际穿越》IMAX 轻微倾斜构图
  },
  edge: {
    pos: new THREE.Vector3(0.0, 0.32, 13.4),
    roll: -0.05,
  },
  polar: {
    pos: new THREE.Vector3(0.5, 15.8, 3.8),
    roll: 0.0,
  },
  closeup: {
    pos: new THREE.Vector3(-2.6, 1.05, 6.9),
    roll: -0.18,
  },
};

const state = {
  ...DEFAULTS,
  currentRoll: PRESETS.classic.roll,
  targetRoll: PRESETS.classic.roll,
  transition: null,
};

// --- Three.js 场景与渲染器初始化 ---
const container = document.getElementById('canvas-container');

const renderer = new THREE.WebGLRenderer({
  antialias: false,
  powerPreference: 'high-performance',
  stencil: false,
  depth: false,
});

// 检测是否为软件 WebGL（如 SwiftShader / llvmpipe），自动适配渲染倍率保证流畅交互
let isSoftwareGL = false;
try {
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  if (dbg) {
    const rendererStr = gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '';
    isSoftwareGL = /SwiftShader|llvmpipe|Software|Mesa|Microsoft Basic/i.test(rendererStr);
  }
} catch (_) {
  // ignore
}

let renderScale = isSoftwareGL ? 0.45 : Math.min(window.devicePixelRatio || 1, 1.5);
let maxSteps = isSoftwareGL ? 82 : 124;

renderer.setPixelRatio(renderScale);
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.NoToneMapping; // 由自定义 ACES 胶片后处理接管
container.appendChild(renderer.domElement);

// 驱动交互的 3D 透视相机 + OrbitControls
const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 200);
camera.position.copy(PRESETS.classic.pos);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.055;
controls.enablePan = false;
controls.rotateSpeed = 0.62;
controls.zoomSpeed = 0.85;
controls.minDistance = 4.3;
controls.maxDistance = 34.0;
controls.autoRotate = state.autoOrbit;
controls.autoRotateSpeed = 0.36;
controls.target.set(0, 0, 0);
controls.update();

// 全屏光线追踪场景
const rtScene = new THREE.Scene();
const rtCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

const drawingSize = new THREE.Vector2();
renderer.getDrawingBufferSize(drawingSize);

const noiseTexture = createTileableNoiseTexture(256);

const bhUniforms = {
  uResolution: { value: drawingSize.clone() },
  uTime: { value: 0 },
  uCameraPos: { value: camera.position.clone() },
  uCameraBasis: { value: new THREE.Matrix3() },
  uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) },
  uSpin: { value: state.spin },
  uDoppler: { value: state.doppler },
  uGravity: { value: state.gravity },
  uDiskIntensity: { value: state.disk },
  uMaxSteps: { value: maxSteps },
  uNoiseTex: { value: noiseTexture },
};

const bhMaterial = new THREE.ShaderMaterial({
  vertexShader: blackholeVertexShader,
  fragmentShader: blackholeFragmentShader,
  uniforms: bhUniforms,
  depthWrite: false,
  depthTest: false,
});

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), bhMaterial);
rtScene.add(quad);

// --- HDR 后处理管线 (UnrealBloomPass + IMAX 变形光晕 & ACES 色调映射) ---
const renderTarget = new THREE.WebGLRenderTarget(drawingSize.x, drawingSize.y, {
  type: THREE.HalfFloatType,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  format: THREE.RGBAFormat,
});

const composer = new EffectComposer(renderer, renderTarget);
const renderPass = new RenderPass(rtScene, rtCamera);
composer.addPass(renderPass);

const bloomPass = new UnrealBloomPass(
  new THREE.Vector2(drawingSize.x, drawingSize.y),
  state.bloom * 0.55, // strength
  0.72,               // radius
  0.78                // threshold
);
composer.addPass(bloomPass);

const cinematicPass = new ShaderPass(CinematicShader);
cinematicPass.uniforms.uResolution.value = drawingSize.clone();
cinematicPass.uniforms.uFlareStrength.value = state.bloom * 0.55;
cinematicPass.uniforms.uExposure.value = 1.04;
composer.addPass(cinematicPass);

// --- 相机基向量更新（支持电影倾斜角） ---
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _forward = new THREE.Vector3();
const _rolledRight = new THREE.Vector3();
const _rolledUp = new THREE.Vector3();

function updateCameraUniforms() {
  camera.updateMatrixWorld();
  camera.matrixWorld.extractBasis(_right, _up, _forward);
  _forward.negate().normalize();

  const c = Math.cos(state.currentRoll);
  const s = Math.sin(state.currentRoll);
  _rolledRight.copy(_right).multiplyScalar(c).addScaledVector(_up, s);
  _rolledUp.copy(_up).multiplyScalar(c).addScaledVector(_right, -s);

  bhUniforms.uCameraPos.value.copy(camera.position);
  bhUniforms.uCameraBasis.value.set(
    _rolledRight.x, _rolledUp.x, _forward.x,
    _rolledRight.y, _rolledUp.y, _forward.y,
    _rolledRight.z, _rolledUp.z, _forward.z
  );
  bhUniforms.uFovTan.value = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
}

// --- 机位平滑过渡 ---
function transitionToPreset(name) {
  const preset = PRESETS[name];
  if (!preset) return;

  state.transition = {
    startPos: camera.position.clone(),
    endPos: preset.pos.clone(),
    startRoll: state.currentRoll,
    endRoll: preset.roll,
    elapsed: 0,
    duration: 1.35,
  };
  state.targetRoll = preset.roll;

  document.querySelectorAll('[data-preset]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.preset === name);
  });
}

controls.addEventListener('start', () => {
  state.transition = null;
});

// --- UI 交互绑定 ---
const elSpin = document.getElementById('slider-spin');
const elDoppler = document.getElementById('slider-doppler');
const elGravity = document.getElementById('slider-gravity');
const elDisk = document.getElementById('slider-disk');
const elBloom = document.getElementById('slider-bloom');

const valSpin = document.getElementById('val-spin');
const valDoppler = document.getElementById('val-doppler');
const valGravity = document.getElementById('val-gravity');
const valDisk = document.getElementById('val-disk');
const valBloom = document.getElementById('val-bloom');

const btnAutoOrbit = document.getElementById('btn-auto-orbit');
const btnTogglePanel = document.getElementById('btn-toggle-panel');
const btnHideHud = document.getElementById('btn-hide-hud');
const btnRestoreHud = document.getElementById('btn-restore-hud');
const btnReset = document.getElementById('btn-reset');
const drawer = document.getElementById('control-drawer');

const telDistance = document.getElementById('tel-distance');
const telDilation = document.getElementById('tel-dilation');
const telInclination = document.getElementById('tel-inclination');

function syncUI() {
  elSpin.value = state.spin;
  elDoppler.value = state.doppler;
  elGravity.value = state.gravity;
  elDisk.value = state.disk;
  elBloom.value = state.bloom;

  valSpin.textContent = `${state.spin.toFixed(2)}×`;
  valDoppler.textContent = state.doppler.toFixed(2);
  valGravity.textContent = state.gravity.toFixed(2);
  valDisk.textContent = state.disk.toFixed(2);
  valBloom.textContent = state.bloom.toFixed(2);

  bhUniforms.uSpin.value = state.spin;
  bhUniforms.uDoppler.value = state.doppler;
  bhUniforms.uGravity.value = state.gravity;
  bhUniforms.uDiskIntensity.value = state.disk;

  bloomPass.strength = state.bloom * 0.55;
  cinematicPass.uniforms.uFlareStrength.value = state.bloom * 0.55;

  controls.autoRotate = state.autoOrbit;
  btnAutoOrbit.classList.toggle('active', state.autoOrbit);
  btnAutoOrbit.setAttribute('aria-pressed', String(state.autoOrbit));
}

elSpin.addEventListener('input', (e) => {
  state.spin = parseFloat(e.target.value);
  syncUI();
});
elDoppler.addEventListener('input', (e) => {
  state.doppler = parseFloat(e.target.value);
  syncUI();
});
elGravity.addEventListener('input', (e) => {
  state.gravity = parseFloat(e.target.value);
  syncUI();
});
elDisk.addEventListener('input', (e) => {
  state.disk = parseFloat(e.target.value);
  syncUI();
});
elBloom.addEventListener('input', (e) => {
  state.bloom = parseFloat(e.target.value);
  syncUI();
});

btnAutoOrbit.addEventListener('click', () => {
  state.autoOrbit = !state.autoOrbit;
  syncUI();
});

btnTogglePanel.addEventListener('click', () => {
  const isCollapsed = drawer.classList.toggle('collapsed');
  btnTogglePanel.classList.toggle('active', !isCollapsed);
  btnTogglePanel.setAttribute('aria-expanded', String(!isCollapsed));
});

function setHudHidden(hidden) {
  document.body.classList.toggle('hud-hidden', hidden);
  btnRestoreHud.classList.toggle('hidden', !hidden);
}

btnHideHud.addEventListener('click', () => setHudHidden(true));
btnRestoreHud.addEventListener('click', () => setHudHidden(false));

window.addEventListener('keydown', (e) => {
  if (e.key === 'h' || e.key === 'H') {
    setHudHidden(!document.body.classList.contains('hud-hidden'));
  }
});

document.querySelectorAll('[data-preset]').forEach((btn) => {
  btn.addEventListener('click', () => transitionToPreset(btn.dataset.preset));
});

btnReset.addEventListener('click', () => {
  Object.assign(state, DEFAULTS);
  syncUI();
  transitionToPreset('classic');
});

// --- 窗口尺寸与动态性能自适应 ---
function applyResolution() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();

  renderer.setPixelRatio(renderScale);
  renderer.setSize(w, h);
  composer.setSize(w, h);

  renderer.getDrawingBufferSize(drawingSize);
  bloomPass.setSize(drawingSize.x, drawingSize.y);
  bhUniforms.uResolution.value.copy(drawingSize);
  cinematicPass.uniforms.uResolution.value.copy(drawingSize);
}
window.addEventListener('resize', applyResolution);

// --- 主渲染循环 ---
const clock = new THREE.Clock();
let telemetryTimer = 0;
let slowFrames = 0;

function animate() {
  requestAnimationFrame(animate);

  const frameStart = performance.now();
  const delta = Math.min(clock.getDelta(), 0.05);
  const elapsed = clock.elapsedTime;

  if (state.transition) {
    const tr = state.transition;
    tr.elapsed += delta;
    const t = Math.min(tr.elapsed / tr.duration, 1.0);
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const rStart = tr.startPos.length();
    const rEnd = tr.endPos.length();
    const dirStart = tr.startPos.clone().normalize();
    const dirEnd = tr.endPos.clone().normalize();
    const dirCur = dirStart.lerp(dirEnd, ease).normalize();
    const rCur = THREE.MathUtils.lerp(rStart, rEnd, ease);

    camera.position.copy(dirCur).multiplyScalar(rCur);
    state.currentRoll = THREE.MathUtils.lerp(tr.startRoll, tr.endRoll, ease);

    if (t >= 1.0) {
      state.transition = null;
    }
  }

  controls.update();
  updateCameraUniforms();

  bhUniforms.uTime.value = elapsed;
  cinematicPass.uniforms.uTime.value = elapsed;

  composer.render();

  // 如果帧耗时持续过高（低配设备或纯软件渲染），自动降尺度保流畅
  const frameMs = performance.now() - frameStart;
  if (frameMs > 75 && renderScale > 0.35) {
    slowFrames++;
    if (slowFrames >= 3) {
      slowFrames = 0;
      renderScale = Math.max(0.35, renderScale * 0.78);
      maxSteps = Math.max(72, Math.floor(maxSteps * 0.88));
      bhUniforms.uMaxSteps.value = maxSteps;
      applyResolution();
    }
  } else {
    slowFrames = 0;
  }

  // 更新遥测数据（约 12Hz）
  telemetryTimer += delta;
  if (telemetryTimer > 0.08) {
    telemetryTimer = 0;
    const r = camera.position.length();
    const dilation = 1.0 / Math.sqrt(Math.max(1.0 - 1.0 / r, 0.02));
    const incDeg = Math.abs(Math.asin(THREE.MathUtils.clamp(camera.position.y / r, -1, 1)) * 180 / Math.PI);

    telDistance.innerHTML = `${r.toFixed(2)} R<sub>s</sub>`;
    telDilation.textContent = `${dilation.toFixed(3)}×`;
    telInclination.textContent = `${incDeg.toFixed(1)}°`;
  }
}

syncUI();
animate();
