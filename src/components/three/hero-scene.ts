/** The live chain as a helix of blocks. Blocks whose coinbase already follows BIP54 are lit. */
import * as THREE from "three";
import type { ChainBlock } from "@/lib/mempool-blocks";
import { Kit, ink } from "./kit";
import { clamp01, mix, outBack, rand, smooth } from "./math";
import { Viewer } from "./viewer";

const COUNT = 26;
const STEP = 1.95;

export type HeroScene = {
  setBlocks(blocks: ChainBlock[]): void;
  setActive(active: boolean): void;
  dispose(): void;
};

export function createHeroScene(
  container: HTMLElement,
  { reducedMotion }: { reducedMotion: boolean },
): HeroScene {
  let dirty = true;
  const viewer = new Viewer(container, () => {
    dirty = true;
  });
  const kit = new Kit(viewer.environment, Number.NaN);
  (kit.scene.fog as THREE.Fog).near = 12;
  (kit.scene.fog as THREE.Fog).far = 44;
  const camera = new THREE.PerspectiveCamera(36, 1, 0.3, 90);
  const canvas = viewer.renderer.domElement;

  const cores = kit.boxes(COUNT, { glow: 0.9 });
  cores.mesh.castShadow = false;
  const plates = kit.boxes(COUNT * 12, { glow: 0.16 });
  const links = kit.boxes(COUNT * 3, { glow: 0.25 });
  const dust = kit.boxes(70, { sharp: true, glow: 0.6 });
  dust.mesh.castShadow = false;
  const shell = kit.keep(
    new THREE.MeshPhysicalMaterial({
      color: 0xaebbd0,
      roughness: 0.08,
      metalness: 0,
      transparent: true,
      opacity: 0.13,
      depthWrite: false,
      clearcoat: 1,
      envMapIntensity: 2.4,
    }),
  );
  const shells = Array.from({ length: COUNT }, () => kit.mesh(kit.unitBox, shell, false));
  const tip = kit.label({ px: 13, anchor: [0.5, 0] });
  const focus = kit.label({ px: 13, anchor: [0.5, 0] });

  const mint = ink("mint");
  const amber = ink("amber");
  const steel = ink("steel", 0.5);
  const slate = ink("slate", 0.8);
  const c = new THREE.Color();
  const lit = new Float32Array(COUNT);

  let blocks: ChainBlock[] = [];
  let tipHeight = 0;
  let shift = 0; // 1 → 0 while a new block joins
  let active = true;
  let frame = 0;
  let last = performance.now();
  let clock = 0;
  let intro = reducedMotion ? 1 : 0;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, over: false };
  let hovered = -1;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2(9, 9);

  const at = (i: number, out: THREE.Vector3) => {
    const a = i * 0.5 - 0.5 + (reducedMotion ? 0 : Math.sin(clock * 0.1) * 0.15);
    const r = 1.1 + Math.min(i, 8) * 0.17;
    return out.set(Math.cos(a) * r, Math.sin(a) * r, -i * STEP);
  };

  const move = (e: PointerEvent) => {
    const rect = container.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    pointer.over = x >= 0 && x <= 1 && y >= 0 && y <= 1;
    pointer.tx = clamp01(x) * 2 - 1;
    pointer.ty = clamp01(y) * 2 - 1;
    ndc.set(pointer.tx, -pointer.ty);
    dirty = true;
  };
  window.addEventListener("pointermove", move, { passive: true });

  const p = new THREE.Vector3();
  const q = new THREE.Vector3();

  function draw(dt: number) {
    const wide = viewer.width > 900;
    const ease = 1 - Math.exp(-dt * 4);
    pointer.x = mix(pointer.x, pointer.tx, ease);
    pointer.y = mix(pointer.y, pointer.ty, ease);

    // Desktop: chain sits right of the headline. Mobile: centered in its own strip.
    const fit = Math.max(1, 1.25 / (viewer.width / viewer.height));
    const distance = (wide ? 8.4 : 7.4 * Math.min(fit, 1.5)) + (1 - smooth(intro)) * 7;
    camera.position.set(
      (wide ? -2.6 : -1.9) + pointer.x * 0.5,
      1.5 - pointer.y * 0.4,
      distance,
    );
    camera.lookAt(wide ? -2.3 : 0.1, 0.1, -3.5);

    if (pointer.over) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(ndc, camera);
      const hit = raycaster.intersectObjects(shells, false)[0];
      hovered = hit ? shells.indexOf(hit.object as THREE.Mesh) : -1;
    } else hovered = -1;

    for (let i = 0; i < COUNT; i++) {
      const block = blocks[i];
      const slot = i - shift;
      at(slot, p);
      const grow = outBack(clamp01(intro * 2.4 - i * 0.07)) * (i === 0 ? 1 - shift * 0.6 : 1);
      const goal = block?.bip54Compatible ? 1 : 0;
      lit[i] = mix(lit[i]!, goal, reducedMotion ? 1 : ease * 0.7);
      const on = lit[i]!;
      const hover = hovered === i ? 1 : 0;
      const size = 1.34 * grow * (1 + hover * 0.08);
      const ry = slot * 0.32 + clock * 0.06;
      const rx = slot * 0.18;
      const beat = reducedMotion ? 1 : 0.9 + 0.1 * Math.sin(clock * 1.6 - i * 0.7);

      shells[i]!.position.copy(p);
      shells[i]!.rotation.set(rx, ry, 0);
      shells[i]!.scale.setScalar(Math.max(0.001, size));

      c.copy(steel).multiplyScalar(0.55).lerp(mint, on);
      c.multiplyScalar(mix(1, 1.5 * beat, on) + hover * 0.5);
      const core = size * mix(0.3, 0.5, on);
      cores.set(i, p.x, p.y, p.z, core, core, core, c, rx, ry, 0);

      // Cage: the twelve edges of the block.
      const m = shells[i]!.matrixWorld;
      shells[i]!.updateMatrixWorld();
      for (let e = 0; e < 12; e++) {
        const axis = Math.floor(e / 4);
        const u = e % 2 ? 0.48 : -0.48;
        const v = e % 4 < 2 ? 0.48 : -0.48;
        q.set(axis === 0 ? 0 : u, axis === 1 ? 0 : axis === 0 ? u : v, axis === 2 ? 0 : v);
        q.applyMatrix4(m);
        const thick = 0.07 * grow;
        c.copy(slate).lerp(mint, on * 0.55);
        if (i === 0) c.lerp(amber, 0.6 * (1 - on));
        c.multiplyScalar(1 + hover * 0.8);
        plates.set(
          i * 12 + e,
          q.x, q.y, q.z,
          axis === 0 ? size : thick,
          axis === 1 ? size : thick,
          axis === 2 ? size : thick,
          c, rx, ry, 0,
        );
      }

      // Three beads join each block to its parent.
      at(slot + 1, q);
      for (let n = 0; n < 3; n++) {
        const k = 0.36 + n * 0.14;
        const s = 0.13 * grow * (i < COUNT - 1 ? 1 : 0);
        c.copy(slate).lerp(amber, 0.55);
        links.set(i * 3 + n, mix(p.x, q.x, k), mix(p.y, q.y, k), mix(p.z, q.z, k), s, s, s, c, 0.6, ry, 0.6);
      }
    }
    for (let i = 0; i < dust.count; i++) {
      const s = 0.012 + rand(i + 6) * 0.025;
      const z = ((rand(i + 90) * 46 + clock * 0.25) % 46) - 40;
      c.copy(amber).multiplyScalar(0.35 + rand(i) * 0.6);
      dust.set(i, 1 + rand(i + 1) * 13, (rand(i + 2) - 0.5) * 15, z, s, s, s, c);
    }
    cores.commit();
    plates.commit();
    links.commit();
    dust.commit();

    const first = blocks[0];
    at(-shift, p);
    tip.set(
      first ? `Block ${first.height.toLocaleString("en-US")}\n${first.poolName}` : "",
      first?.bip54Compatible ? "mint" : "amber",
      p.x,
      p.y + 1.05,
      p.z + 0.3,
      smooth(intro * 2 - 1) * (hovered > 0 ? 0.35 : 1),
    );
    const over = hovered > 0 ? blocks[hovered] : undefined;
    if (over) at(hovered, p);
    focus.set(
      over
        ? `Block ${over.height.toLocaleString("en-US")}\n${over.poolName}, ${over.bip54Compatible === null ? "not checked yet" : over.bip54Compatible ? "BIP54-ready" : "not BIP54-ready"}`
        : "",
      over?.bip54Compatible ? "mint" : "steel",
      p.x,
      p.y + 1,
      p.z + 0.3,
    );
    viewer.draw(kit, camera, { x: 0, y: 0, w: viewer.width, h: viewer.height });
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!active || document.hidden) return;
    if (!reducedMotion) {
      clock += dt;
      intro = Math.min(1, intro + dt / 2.2);
      shift = Math.max(0, shift - dt / 1.4);
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    viewer.watchPerformance(dt);
    draw(dt);
  }
  frame = requestAnimationFrame(tick);
  canvas.setAttribute("aria-hidden", "true");

  return {
    setBlocks(next) {
      const top = next[0]?.height ?? 0;
      if (!reducedMotion && tipHeight && top > tipHeight) {
        shift = 1;
        lit.copyWithin(1, 0);
        lit[0] = 0;
      }
      tipHeight = top;
      blocks = next.slice(0, COUNT);
      dirty = true;
    },
    setActive(next) {
      active = next;
    },
    dispose() {
      cancelAnimationFrame(frame);
      window.removeEventListener("pointermove", move);
      kit.dispose();
      viewer.dispose();
    },
  };
}
