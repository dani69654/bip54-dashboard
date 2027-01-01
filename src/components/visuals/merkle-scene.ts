/**
 * three.js scene for the Merkle figure. Loaded with a dynamic import only when
 * the figure scrolls into view, so three.js never weighs on initial page load.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import {
  EDGES,
  NODES,
  edgeState,
  nodeState,
  type MerkleMode,
  type Tone,
} from "@/components/visuals/merkle-model";

export type MerkleScene = {
  setMode: (mode: MerkleMode) => void;
  setActive: (active: boolean) => void;
  dispose: () => void;
};

const TONE_TOKEN: Record<Tone, string> = {
  muted: "--fg-subtle",
  hash: "--fg-muted",
  accent: "--accent",
  danger: "--danger",
  success: "--success",
  path: "--warning",
};

function readTones(el: HTMLElement): Record<Tone, THREE.Color> {
  const css = getComputedStyle(el);
  const out = {} as Record<Tone, THREE.Color>;
  for (const [tone, token] of Object.entries(TONE_TOKEN) as [Tone, string][]) {
    out[tone] = new THREE.Color(css.getPropertyValue(token).trim() || "#888");
  }
  return out;
}

function makeLabel(text: string, color: string): THREE.Sprite {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d")!;
  const font = "500 44px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.font = font;
  const w = Math.ceil(ctx.measureText(text).width) + 24;
  canvas.width = w;
  canvas.height = 64;
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, w / 2, 34);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }),
  );
  const h = 0.3;
  sprite.scale.set((w / 64) * h, h, 1);
  return sprite;
}

type Animated = {
  group: THREE.Object3D;
  material: THREE.MeshStandardMaterial;
  targetScale: number;
  targetColor: THREE.Color;
  pulse: boolean;
};

export function createMerkleScene(
  container: HTMLElement,
  initialMode: MerkleMode,
  { reducedMotion }: { reducedMotion: boolean },
): MerkleScene {
  const tones = readTones(container);
  const fg = getComputedStyle(container).getPropertyValue("--fg").trim() || "#e8eaef";

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  container.appendChild(renderer.domElement);
  renderer.domElement.style.display = "block";
  renderer.domElement.style.touchAction = "pan-y";

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 100);
  camera.position.set(0.3, 1.8, 6.6);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0.4, 1.4, 0);
  controls.enableZoom = false; // never hijack page scroll
  controls.enablePan = false;
  controls.enableDamping = true;
  controls.minPolarAngle = Math.PI * 0.3;
  controls.maxPolarAngle = Math.PI * 0.62;
  controls.minAzimuthAngle = -Math.PI * 0.35;
  controls.maxAzimuthAngle = Math.PI * 0.35;
  controls.autoRotate = !reducedMotion;
  controls.autoRotateSpeed = 0.6;
  controls.update();

  scene.add(new THREE.AmbientLight(0xffffff, 0.55));
  const key = new THREE.DirectionalLight(0xffffff, 1.6);
  key.position.set(4, 6, 8);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xd4a35c, 0.6);
  rim.position.set(-6, 2, -4);
  scene.add(rim);

  const root = new THREE.Group();
  scene.add(root);

  const geoms = {
    tx: new THREE.BoxGeometry(1.15, 0.42, 0.42),
    hash: new THREE.IcosahedronGeometry(0.27, 1),
    phantom: new THREE.OctahedronGeometry(0.26, 0),
  };

  const nodes = new Map<string, Animated>();
  const positions = new Map<string, THREE.Vector3>();

  for (const n of NODES) {
    const pos = new THREE.Vector3(n.x, n.y, 0);
    positions.set(n.id, pos);
    const material = new THREE.MeshStandardMaterial({
      color: tones.muted.clone(),
      emissive: tones.muted.clone(),
      emissiveIntensity: 0.25,
      roughness: 0.45,
      metalness: 0.15,
      transparent: n.kind === "phantom",
      opacity: n.kind === "phantom" ? 0.85 : 1,
    });
    const mesh = new THREE.Mesh(geoms[n.kind], material);
    const group = new THREE.Group();
    group.position.copy(pos);
    group.add(mesh);
    const label = makeLabel(n.label, fg);
    label.position.set(0, n.kind === "tx" ? -0.42 : -0.5, 0.05);
    group.add(label);
    root.add(group);
    nodes.set(n.id, {
      group,
      material,
      targetScale: 1,
      targetColor: tones.muted.clone(),
      pulse: false,
    });
  }

  const edgeGeom = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  const edges = EDGES.map(([from, to]) => {
    const a = positions.get(from)!;
    const b = positions.get(to)!;
    const material = new THREE.MeshStandardMaterial({
      color: tones.muted.clone(),
      emissive: tones.muted.clone(),
      emissiveIntensity: 0.3,
      transparent: true,
      opacity: 0.7,
    });
    const mesh = new THREE.Mesh(edgeGeom, material);
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const dir = b.clone().sub(a);
    mesh.position.copy(mid);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
    const length = dir.length();
    root.add(mesh);
    return {
      from,
      to,
      mesh,
      material,
      length,
      radius: 0.022,
      targetRadius: 0.022,
      targetScale: 1,
      scale: 1,
      targetColor: tones.muted.clone(),
    };
  });

  function applyMode(mode: MerkleMode, instant: boolean) {
    for (const n of NODES) {
      const s = nodeState(n.id, mode);
      const a = nodes.get(n.id)!;
      a.targetScale = s.visible ? 1 : 0;
      a.targetColor.copy(tones[s.tone]);
      a.pulse = mode === "attack" && n.id === "p2";
      if (instant) {
        a.group.scale.setScalar(a.targetScale);
        a.material.color.copy(a.targetColor);
        a.material.emissive.copy(a.targetColor);
      }
    }
    for (const e of edges) {
      const s = edgeState(e.from, e.to, mode);
      e.targetScale = s.visible ? 1 : 0;
      e.targetRadius = s.tone === "path" ? 0.05 : 0.022;
      e.targetColor.copy(tones[s.tone]);
      if (instant) {
        e.scale = e.targetScale;
        e.radius = e.targetRadius;
        e.material.color.copy(e.targetColor);
        e.material.emissive.copy(e.targetColor);
      }
    }
  }

  function resize() {
    const w = container.clientWidth;
    const h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    renderer.domElement.style.width = `${w}px`;
    renderer.domElement.style.height = `${h}px`;
    camera.aspect = w / h;
    // Pull back on narrow screens so the whole tree stays in frame.
    camera.position.setLength(w < 520 ? 7.6 : 6.6);
    camera.updateProjectionMatrix();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);
  resize();

  applyMode(initialMode, true);

  const clock = new THREE.Clock();
  let active = true;
  let frame = 0;

  function tick() {
    frame = requestAnimationFrame(tick);
    if (!active || document.hidden) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    const k = reducedMotion ? 1 : 1 - Math.exp(-dt * 7);
    const t = clock.elapsedTime;
    for (const a of nodes.values()) {
      const s = THREE.MathUtils.lerp(a.group.scale.x, a.targetScale, k);
      const pulse = a.pulse && !reducedMotion ? 1 + Math.sin(t * 4) * 0.12 : 1;
      a.group.scale.setScalar(s * pulse);
      a.group.visible = s > 0.01;
      a.material.color.lerp(a.targetColor, k);
      a.material.emissive.lerp(a.targetColor, k);
      a.material.emissiveIntensity = a.pulse ? 0.6 + Math.sin(t * 4) * 0.25 : 0.25;
    }
    for (const e of edges) {
      e.scale = THREE.MathUtils.lerp(e.scale, e.targetScale, k);
      e.radius = THREE.MathUtils.lerp(e.radius, e.targetRadius, k);
      e.mesh.scale.set(e.radius, e.length * e.scale, e.radius);
      e.mesh.visible = e.scale > 0.01;
      e.material.color.lerp(e.targetColor, k);
      e.material.emissive.lerp(e.targetColor, k);
    }
    controls.update();
    renderer.render(scene, camera);
  }
  tick();

  return {
    setMode: (mode) => applyMode(mode, reducedMotion),
    setActive: (value) => {
      active = value;
      if (value) clock.getDelta(); // drop the paused interval
    },
    dispose: () => {
      cancelAnimationFrame(frame);
      ro.disconnect();
      controls.dispose();
      scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.material.dispose();
        } else if (obj instanceof THREE.Sprite) {
          obj.material.map?.dispose();
          obj.material.dispose();
        }
      });
      Object.values(geoms).forEach((g) => g.dispose());
      edgeGeom.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
