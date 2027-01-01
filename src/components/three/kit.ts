import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { BACKGROUND } from "./viewer";

/** Color carries meaning everywhere: amber = bitcoin, red = attack, mint = BIP54. */
export const INK = {
  amber: 0xffa02e,
  red: 0xff4b3e,
  mint: 0x35e3a4,
  steel: 0x8f9bb0,
  slate: 0x3a4456,
  coal: 0x1a202b,
  white: 0xf3f0ea,
} as const;

export type Ink = keyof typeof INK;

const CSS: Record<Ink, string> = {
  amber: "#ffc27a",
  red: "#ff9a91",
  mint: "#7df0c6",
  steel: "#b9c2d2",
  slate: "#8792a6",
  coal: "#5b6579",
  white: "#f3f0ea",
};

const tmpColor = new THREE.Color();
const tmpMatrix = new THREE.Matrix4();
const tmpPos = new THREE.Vector3();
const tmpScale = new THREE.Vector3();
const tmpQuat = new THREE.Quaternion();
const tmpEuler = new THREE.Euler();

export function ink(name: Ink, intensity = 1): THREE.Color {
  return new THREE.Color(INK[name]).multiplyScalar(intensity);
}

type LabelOptions = { px?: number; minor?: boolean; anchor?: [number, number] };
type Painted = { texture: THREE.CanvasTexture; w: number; h: number };

/** Text that keeps a constant size on screen, whatever the camera does. */
export class Label {
  readonly sprite: THREE.Sprite;
  private key = "";
  private w = 1;
  private h = 1;
  readonly minor: boolean;
  private px: number;

  constructor(
    private kit: Kit,
    { px = 13, minor = false, anchor = [0.5, 0.5] }: LabelOptions = {},
  ) {
    this.px = px;
    this.minor = minor;
    this.sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        transparent: true,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    this.sprite.center.set(anchor[0], anchor[1]);
    this.sprite.renderOrder = 20;
  }

  /** `\n` separates a bold first line from smaller detail lines. */
  set(
    text: string,
    color: Ink,
    x: number,
    y: number,
    z: number,
    opacity = 1,
  ): void {
    const visible = opacity > 0.02 && text !== "";
    this.sprite.visible = visible;
    if (!visible) return;
    const key = `${this.px}|${color}|${text}`;
    if (key !== this.key) {
      this.key = key;
      const painted = this.kit.paint(key, text, color, this.px);
      this.sprite.material.map = painted.texture;
      this.sprite.material.needsUpdate = true;
      this.w = painted.w;
      this.h = painted.h;
    }
    this.sprite.position.set(x, y, z);
    this.sprite.material.opacity = opacity;
  }

  layout(camera: THREE.PerspectiveCamera, viewH: number, shrink: number) {
    tmpPos.copy(this.sprite.position).applyMatrix4(camera.matrixWorldInverse);
    const perPixel =
      (2 * Math.max(0.1, -tmpPos.z) * Math.tan((camera.fov * Math.PI) / 360)) /
      viewH;
    this.sprite.scale.set(this.w * perPixel * shrink, this.h * perPixel * shrink, 1);
  }
}

/** Many boxes, one draw call. Each instance has its own transform and color. */
export class Boxes {
  readonly mesh: THREE.InstancedMesh;

  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, count: number) {
    this.mesh = new THREE.InstancedMesh(geometry, material, count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
    for (let i = 0; i < count; i++) {
      this.mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
      this.mesh.setColorAt(i, tmpColor.set(0xffffff));
    }
  }

  get count() {
    return this.mesh.count;
  }

  set(
    i: number,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
    color: THREE.Color,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    tmpMatrix.compose(
      tmpPos.set(x, y, z),
      tmpQuat.setFromEuler(tmpEuler.set(rx, ry, rz)),
      tmpScale.set(sx, sy, sz),
    );
    this.mesh.setMatrixAt(i, tmpMatrix);
    this.mesh.setColorAt(i, color);
  }

  hide(i: number) {
    this.mesh.setMatrixAt(i, tmpMatrix.makeScale(0, 0, 0));
  }

  commit() {
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** Scene, lights, floor and factories shared by every scene. */
export class Kit {
  readonly scene = new THREE.Scene();
  readonly root = new THREE.Group();
  private labels: Label[] = [];
  private cache = new Map<string, Painted>();
  private sans: string;
  private disposables: { dispose(): void }[] = [];
  readonly unitBox: RoundedBoxGeometry;
  readonly sharpBox: THREE.BoxGeometry;

  constructor(environment: THREE.Texture, floorY = 0) {
    const css = getComputedStyle(document.documentElement);
    this.sans =
      css.getPropertyValue("--font-sans").trim() || "ui-sans-serif, sans-serif";

    this.scene.background = new THREE.Color(BACKGROUND);
    this.scene.fog = new THREE.Fog(BACKGROUND, 26, 62);
    this.scene.environment = environment;
    this.scene.environmentIntensity = 0.45;
    this.scene.add(this.root);

    const key = new THREE.DirectionalLight(0xfff1dd, 2.6);
    key.position.set(-7, 14, 9);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.left = -14;
    key.shadow.camera.right = 14;
    key.shadow.camera.top = 12;
    key.shadow.camera.bottom = -12;
    key.shadow.camera.far = 40;
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = 0.03;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0x9db8ee, 1);
    rim.position.set(8, 5, -10);
    this.scene.add(rim);

    this.unitBox = this.keep(new RoundedBoxGeometry(1, 1, 1, 3, 0.09));
    this.sharpBox = this.keep(new THREE.BoxGeometry(1, 1, 1));

    if (Number.isFinite(floorY)) this.addFloor(floorY);
  }

  keep<T extends { dispose(): void }>(item: T): T {
    this.disposables.push(item);
    return item;
  }

  private addFloor(y: number) {
    const floor = new THREE.Mesh(
      this.keep(new THREE.CircleGeometry(60, 64)),
      this.keep(
        new THREE.MeshStandardMaterial({
          color: 0x0c1017,
          roughness: 0.85,
          metalness: 0.1,
          envMapIntensity: 0.35,
        }),
      ),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = y;
    floor.receiveShadow = true;
    this.scene.add(floor);
  }

  /** Solid painted metal. `glow` adds emission; above ~1 it blooms. */
  metal(color: Ink, glow = 0, opacity = 1): THREE.MeshPhysicalMaterial {
    return this.keep(
      new THREE.MeshPhysicalMaterial({
        color: INK[color],
        emissive: INK[color],
        emissiveIntensity: glow,
        // Dark furniture stays matte so it never competes with the story.
        roughness: color === "coal" ? 0.8 : 0.34,
        metalness: color === "coal" ? 0.1 : 0.45,
        clearcoat: color === "coal" ? 0 : 0.8,
        clearcoatRoughness: 0.25,
        transparent: opacity < 1,
        opacity,
        depthWrite: opacity >= 1,
      }),
    );
  }

  /** Unlit light: brightness is set per frame through color. */
  light(color: Ink, intensity = 1, opacity = 1): THREE.MeshBasicMaterial {
    return this.keep(
      new THREE.MeshBasicMaterial({
        color: ink(color, intensity),
        transparent: true,
        opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    );
  }

  /** Lit boxes whose instance color also drives a soft glow. */
  boxes(count: number, { glow = 0.35, sharp = false, opacity = 1 } = {}): Boxes {
    const material = this.keep(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        roughness: 0.38,
        metalness: 0.35,
        transparent: opacity < 1,
        opacity,
      }),
    );
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * ${glow.toFixed(2)};`,
      );
    };
    material.customProgramCacheKey = () => `boxes-${glow}`;
    const boxes = new Boxes(sharp ? this.sharpBox : this.unitBox, material, count);
    this.root.add(boxes.mesh);
    this.keep(boxes.mesh);
    return boxes;
  }

  mesh(
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    shadow = true,
  ): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    this.root.add(mesh);
    return mesh;
  }

  label(options?: LabelOptions): Label {
    const label = new Label(this, options);
    this.labels.push(label);
    this.scene.add(label.sprite);
    return label;
  }

  layoutLabels(camera: THREE.PerspectiveCamera, viewH: number, viewW: number) {
    const small = viewW < 560;
    for (const label of this.labels) {
      if (!label.sprite.visible) continue;
      if (small && label.minor) {
        label.sprite.visible = false;
        continue;
      }
      label.layout(camera, viewH, small ? 0.84 : 1);
    }
  }

  paint(key: string, text: string, color: Ink, px: number): Painted {
    const hit = this.cache.get(key);
    if (hit) return hit;

    const dpr = 3;
    const lines = text.split("\n");
    const small = px * 0.86;
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d")!;
    const font = (i: number) =>
      i === 0 ? `650 ${px}px ${this.sans}` : `450 ${small}px ${this.sans}`;
    let width = 0;
    lines.forEach((line, i) => {
      ctx.font = font(i);
      width = Math.max(width, ctx.measureText(line).width);
    });
    const padX = px * 0.75;
    const padY = px * 0.5;
    const lineH = (i: number) => (i === 0 ? px * 1.28 : small * 1.35);
    const w = Math.ceil(width + padX * 2);
    const h = Math.ceil(lines.reduce((sum, _, i) => sum + lineH(i), 0) + padY * 2);
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.beginPath();
    ctx.roundRect(0.5, 0.5, w - 1, h - 1, 6);
    ctx.fillStyle = "rgba(9,11,16,0.93)";
    ctx.fill();
    ctx.textBaseline = "middle";
    let y = padY;
    lines.forEach((line, i) => {
      ctx.font = font(i);
      ctx.fillStyle = i === 0 ? CSS[color] : "#c3c8d2";
      ctx.fillText(line, padX, y + lineH(i) / 2);
      y += lineH(i);
    });
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    const painted = { texture, w, h };
    this.cache.set(key, painted);
    return painted;
  }

  dispose() {
    this.cache.forEach((p) => p.texture.dispose());
    this.labels.forEach((l) => l.sprite.material.dispose());
    this.disposables.forEach((d) => d.dispose());
  }
}

/** Camera framing: the box of `w`×`h` world units around `at` always fits. */
export type Shot = {
  t: number;
  at: [number, number, number];
  yaw: number;
  pitch: number;
  w: number;
  h: number;
};

export type Scene3D = {
  shots: Shot[];
  /** Must set every animated property: it runs for both worlds each frame. */
  pose: (t: number, bip54: boolean, param: number, clock: number) => void;
};
