/** Plays one attack at a time. Loaded on demand, so three.js stays out of the initial bundle. */
import * as THREE from "three";
import type { FixId } from "@/lib/bip54";
import { Kit, type Scene3D, type Shot } from "./kit";
import { clamp01, inOut, mix } from "./math";
import { buildDuplicate } from "./scenes/duplicate";
import { buildMerkle } from "./scenes/merkle";
import { buildPoison } from "./scenes/poison";
import { buildTimewarp } from "./scenes/timewarp";
import { Viewer } from "./viewer";

export type View = "today" | "compare" | "bip54";

const BUILDERS: Record<FixId, (kit: Kit) => Scene3D> = {
  timewarp: buildTimewarp,
  poison: buildPoison,
  merkle: buildMerkle,
  duplicate: buildDuplicate,
};

const SHOT_BLEND = 2.6;

export type TheaterStage = {
  load(id: FixId, duration: number, param: number): void;
  setParam(value: number): void;
  setView(view: View): void;
  seek(t: number): void;
  /** Run from the current time and stop at `until`. */
  play(until: number): void;
  pause(): void;
  setActive(active: boolean): void;
  dispose(): void;
};

export function createTheaterStage(
  container: HTMLElement,
  {
    view: initialView,
    reducedMotion,
    onTime,
    onStop,
  }: {
    view: View;
    reducedMotion: boolean;
    onTime: (t: number) => void;
    onStop: () => void;
  },
): TheaterStage {
  let dirty = true;
  const viewer = new Viewer(container, () => {
    dirty = true;
  });
  const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 120);

  let kit: Kit | null = null;
  let scene: Scene3D | null = null;
  let duration = 1;
  let param = 0;
  let view = initialView;
  let time = 0;
  let playing = false;
  let stopAt = 0;
  let active = true;
  let frame = 0;
  let last = performance.now();
  let clock = 0;
  let reported = -1;

  /** 1 = all "today", 0 = all "with BIP54". Animated as a wipe. */
  let wipe = view === "bip54" ? 0 : 1;

  const look = { yaw: 0, pitch: 0, toYaw: 0, toPitch: 0 };
  let drag: { x: number; y: number; yaw: number; pitch: number } | null = null;
  const canvas = viewer.renderer.domElement;
  canvas.style.cursor = "grab";

  const down = (e: PointerEvent) => {
    drag = { x: e.clientX, y: e.clientY, yaw: look.toYaw, pitch: look.toPitch };
    canvas.setPointerCapture(e.pointerId);
    canvas.style.cursor = "grabbing";
  };
  const move = (e: PointerEvent) => {
    if (!drag) return;
    look.toYaw = Math.max(-1.1, Math.min(1.1, drag.yaw - (e.clientX - drag.x) * 0.005));
    if (e.pointerType === "mouse") {
      look.toPitch = Math.max(-0.3, Math.min(0.6, drag.pitch + (e.clientY - drag.y) * 0.004));
    }
    dirty = true;
  };
  const up = () => {
    drag = null;
    canvas.style.cursor = "grab";
  };
  const reset = () => {
    look.toYaw = 0;
    look.toPitch = 0;
    dirty = true;
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("dblclick", reset);

  function shotAt(shots: Shot[], t: number): Shot {
    let current = { ...shots[0]! };
    for (const next of shots.slice(1)) {
      const k = inOut((t - next.t) / SHOT_BLEND);
      if (k <= 0) break;
      current = {
        t: next.t,
        at: [0, 1, 2].map((i) => mix(current.at[i]!, next.at[i]!, k)) as Shot["at"],
        yaw: mix(current.yaw, next.yaw, k),
        pitch: mix(current.pitch, next.pitch, k),
        w: mix(current.w, next.w, k),
        h: mix(current.h, next.h, k),
      };
    }
    return current;
  }

  function aim(aspect: number) {
    const shot = shotAt(scene!.shots, time);
    const sway = reducedMotion ? 0 : Math.sin(clock * 0.22) * 0.035;
    const yaw = shot.yaw + look.yaw + sway;
    const pitch = Math.max(0.03, shot.pitch + look.pitch);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const distance = Math.max(shot.h / 2 / tan, shot.w / 2 / (tan * aspect)) + 2;
    camera.position.set(
      shot.at[0] + Math.sin(yaw) * Math.cos(pitch) * distance,
      shot.at[1] + Math.sin(pitch) * distance,
      shot.at[2] + Math.cos(yaw) * Math.cos(pitch) * distance,
    );
    camera.lookAt(shot.at[0], shot.at[1], shot.at[2]);
    // Keep the haze behind the subject when narrow screens push the camera back.
    const fog = kit!.scene.fog as THREE.Fog;
    fog.near = distance + 6;
    fog.far = distance + 44;
  }

  function draw() {
    if (!kit || !scene) return;
    const { width: w, height: h } = viewer;
    if (view === "compare") {
      // Same breakpoint as the HTML tags over the canvas (Tailwind lg).
      const stacked = window.innerWidth < 1024;
      const a = stacked ? { x: 0, y: h / 2, w, h: h / 2 } : { x: 0, y: 0, w: w / 2, h };
      const b = stacked ? { x: 0, y: 0, w, h: h / 2 } : { x: w / 2, y: 0, w: w / 2, h };
      aim(a.w / a.h);
      scene.pose(time, false, param, clock);
      viewer.draw(kit, camera, a);
      scene.pose(time, true, param, clock);
      viewer.draw(kit, camera, b);
      return;
    }
    aim(w / h);
    const full = { x: 0, y: 0, w, h };
    const cut = Math.round(inOut(wipe) * w);
    if (cut > 0) {
      scene.pose(time, false, param, clock);
      viewer.draw(kit, camera, full, { x: 0, y: 0, w: cut, h });
    }
    if (cut < w) {
      scene.pose(time, true, param, clock);
      viewer.draw(kit, camera, full, { x: cut, y: 0, w: w - cut, h });
    }
  }

  function tick(now: number) {
    frame = requestAnimationFrame(tick);
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!active || document.hidden || !scene) return;

    if (playing) {
      time = Math.min(stopAt, time + dt);
      dirty = true;
      if (time >= stopAt) {
        playing = false;
        onStop();
      }
    }
    const goal = view === "bip54" ? 0 : 1;
    if (view !== "compare" && wipe !== goal) {
      wipe = reducedMotion
        ? goal
        : clamp01(wipe + Math.sign(goal - wipe) * (dt / 0.9));
      dirty = true;
    }
    const ease = reducedMotion ? 1 : 1 - Math.exp(-dt * 9);
    look.yaw = mix(look.yaw, look.toYaw, ease);
    look.pitch = mix(look.pitch, look.toPitch, ease);

    if (!reducedMotion) {
      clock += dt;
      dirty = true;
    }
    if (!dirty) return;
    dirty = false;
    viewer.watchPerformance(dt);
    draw();
    if (Math.abs(time - reported) > 0.07 || (time !== reported && !playing)) {
      reported = time;
      onTime(time);
    }
  }
  frame = requestAnimationFrame(tick);

  return {
    load(id, nextDuration, nextParam) {
      kit?.dispose();
      kit = new Kit(viewer.environment);
      scene = BUILDERS[id](kit);
      duration = nextDuration;
      param = nextParam;
      time = 0;
      reported = -1;
      reset();
      look.yaw = 0;
      look.pitch = 0;
    },
    setParam(value) {
      param = value;
      dirty = true;
    },
    setView(next) {
      if (view === "compare" && next !== "compare") wipe = next === "today" ? 1 : 0;
      view = next;
      dirty = true;
    },
    seek(t) {
      time = Math.max(0, Math.min(duration, t));
      dirty = true;
    },
    play(until) {
      stopAt = Math.min(duration, until);
      playing = time < stopAt;
      if (!playing) onStop();
    },
    pause() {
      playing = false;
    },
    setActive(next) {
      active = next;
    },
    dispose() {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("dblclick", reset);
      kit?.dispose();
      viewer.dispose();
    },
  };
}
