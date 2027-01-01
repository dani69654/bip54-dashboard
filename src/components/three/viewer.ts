import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { Kit } from "./kit";

/**
 * Linear values that come out as the CSS --stage color once the neutral tone
 * mapper has pulled the shadows down.
 */
export const BACKGROUND = new THREE.Color().setRGB(
  0.0199,
  0.0208,
  0.0231,
  THREE.LinearSRGBColorSpace,
);

/** Region of the canvas in CSS pixels, origin bottom-left. */
export type Rect = { x: number; y: number; w: number; h: number };

/**
 * Renderer + HDR bloom chain. Anything brighter than 1.0 glows; everything
 * else stays crisp. `draw` can target part of the canvas, which is how the
 * side-by-side and wipe views are done with a single scene.
 */
export class Viewer {
  readonly renderer: THREE.WebGLRenderer;
  readonly environment: THREE.Texture;
  width = 1;
  height = 1;

  private composer: EffectComposer;
  private renderPass: RenderPass;
  private frameW = 0;
  private frameH = 0;
  private ratio: number;
  private slowFrames = 0;
  private observer: ResizeObserver;
  private envTarget: THREE.WebGLRenderTarget;

  constructor(
    private container: HTMLElement,
    private onResize: () => void,
  ) {
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer = new THREE.WebGLRenderer({
      antialias: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setClearColor(BACKGROUND, 1);
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    const canvas = this.renderer.domElement;
    canvas.style.cssText =
      "display:block;width:100%;height:100%;touch-action:pan-y";
    container.appendChild(canvas);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.envTarget = pmrem.fromScene(room, 0.04);
    this.environment = this.envTarget.texture;
    room.dispose();
    pmrem.dispose();

    const target = new THREE.WebGLRenderTarget(1, 1, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(this.renderer, target);
    this.renderPass = new RenderPass(new THREE.Scene(), new THREE.Camera());
    this.composer.addPass(this.renderPass);
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(256, 256), 0.5, 0.55, 1),
    );
    this.composer.addPass(new OutputPass());

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    this.resize();
  }

  private resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.width = w;
    this.height = h;
    this.renderer.setSize(w, h, false);
    this.frameW = 0;
    this.onResize();
  }

  /** Render `kit` so a frame of `frame` size lands at `frame`, cut to `clip`. */
  draw(kit: Kit, camera: THREE.PerspectiveCamera, frame: Rect, clip = frame) {
    if (clip.w < 1 || clip.h < 1) return;
    const w = Math.max(1, Math.round(frame.w));
    const h = Math.max(1, Math.round(frame.h));
    if (w !== this.frameW || h !== this.frameH) {
      this.frameW = w;
      this.frameH = h;
      this.composer.setPixelRatio(this.ratio);
      this.composer.setSize(w, h);
    }
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    kit.layoutLabels(camera, h, w);
    this.renderPass.scene = kit.scene;
    this.renderPass.camera = camera;
    this.renderer.setScissorTest(true);
    this.renderer.setViewport(frame.x, frame.y, w, h);
    this.renderer.setScissor(clip.x, clip.y, clip.w, clip.h);
    this.composer.render();
  }

  /** Drop resolution once if the device can't keep up. */
  watchPerformance(dt: number) {
    if (this.ratio <= 1 || document.hidden) return;
    this.slowFrames = dt > 0.03 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 50) {
      this.slowFrames = 0;
      this.ratio = Math.max(1, this.ratio * 0.7);
      this.renderer.setPixelRatio(this.ratio);
      this.resize();
    }
  }

  dispose() {
    this.observer.disconnect();
    this.composer.passes.forEach((pass) => pass.dispose());
    this.composer.dispose();
    this.envTarget.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}
