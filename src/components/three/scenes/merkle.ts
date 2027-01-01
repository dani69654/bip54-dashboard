import * as THREE from "three";
import { T } from "@/lib/attacks/merkle";
import { ink, type Boxes, type Ink, type Kit, type Scene3D } from "../kit";
import { clamp01, inOut, mix, outBack, outCubic, pulse, rand, seg, smooth } from "../math";

type Vec = [number, number, number];

const BYTE = 0.15;
const ROOT: Vec = [0, 7.3, 0];
const INNER: Vec[] = [
  [-2.5, 5, 0],
  [2.5, 5, 0],
];
const LEAVES: Vec[] = [
  [-3.9, 2.5, 0],
  [-1.3, 2.5, 0],
  [1.3, 2.5, 0],
  [3.9, 2.5, 0],
];
const LEAF_SIZES = [88, 0, 96, 80];
const FAKE: Vec = [-0.35, 0.25, 0.6];
const PHONE: Vec = [7.4, 3.6, 0.6];

/** Byte grid: 8 per row, split down the middle into two 32-byte halves. */
function byteAt(i: number, rows: number, split: number): [number, number] {
  const col = i % 8;
  const row = Math.floor(i / 8);
  const x = (col - 3.5) * BYTE + (col < 4 ? -split : split);
  const y = ((rows - 1) / 2 - row) * BYTE;
  return [x, y];
}

function phoneTexture(kit: Kit, title: string, lines: string[], tone: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 720;
  const ctx = canvas.getContext("2d")!;
  const family =
    getComputedStyle(document.documentElement).getPropertyValue("--font-sans").trim() ||
    "sans-serif";
  ctx.fillStyle = "#0d1118";
  ctx.fillRect(0, 0, 384, 720);
  ctx.fillStyle = "#8f9bb0";
  ctx.font = `500 30px ${family}`;
  ctx.fillText("Light wallet", 34, 74);
  ctx.fillStyle = tone;
  ctx.beginPath();
  ctx.arc(192, 270, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#0d1118";
  ctx.lineWidth = 15;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  if (title === "Rejected") {
    ctx.moveTo(164, 242);
    ctx.lineTo(220, 298);
    ctx.moveTo(220, 242);
    ctx.lineTo(164, 298);
  } else if (title === "Confirmed") {
    ctx.moveTo(156, 272);
    ctx.lineTo(182, 300);
    ctx.lineTo(230, 242);
  } else {
    [160, 192, 224].forEach((x) => {
      ctx.moveTo(x, 270);
      ctx.lineTo(x + 0.1, 270);
    });
  }
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.fillStyle = "#f3f0ea";
  ctx.font = `700 50px ${family}`;
  ctx.fillText(title, 192, 440);
  ctx.fillStyle = "#b9c2d2";
  ctx.font = `450 32px ${family}`;
  lines.forEach((line, i) => ctx.fillText(line, 192, 500 + i * 44));
  const texture = kit.keep(new THREE.CanvasTexture(canvas));
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function buildMerkle(kit: Kit): Scene3D {
  const root = kit.boxes(32, { glow: 0.6 });
  const inner = INNER.map(() => kit.boxes(64, { glow: 0.4 }));
  const leaves = LEAVES.map(() => kit.boxes(104, { glow: 0.35 }));
  const ghost = kit.boxes(64, { glow: 1.1, opacity: 0.55 });
  const fake = kit.boxes(64, { glow: 0.6 });
  const shards = kit.boxes(104, { glow: 0.6 });
  ghost.mesh.castShadow = false;

  const header = kit.mesh(kit.unitBox, kit.metal("coal", 0.05));
  header.position.set(ROOT[0], ROOT[1], -0.28);
  header.scale.set(4.6, 1.15, 0.3);

  // Phone.
  const phone = new THREE.Group();
  phone.position.set(...PHONE);
  phone.rotation.y = -0.34;
  kit.root.add(phone);
  const shell = kit.mesh(kit.unitBox, kit.metal("slate", 0.02));
  shell.scale.set(1.95, 3.6, 0.18);
  phone.add(shell);
  const screens = {
    waiting: phoneTexture(kit, "Checking", ["Waiting for", "a proof"], "#8f9bb0"),
    fooled: phoneTexture(kit, "Confirmed", ["You received", "1,000 BTC"], "#ff4b3e"),
    safe: phoneTexture(kit, "Rejected", ["Proof doesn't", "match any block"], "#35e3a4"),
  };
  const screenMaterial = kit.keep(new THREE.MeshBasicMaterial({ map: screens.waiting }));
  const screen = kit.mesh(kit.keep(new THREE.PlaneGeometry(1.76, 3.3)), screenMaterial, false);
  screen.position.z = 0.1;
  phone.add(screen);

  // Branches.
  const tube = kit.keep(new THREE.CylinderGeometry(1, 1, 1, 12, 1, true));
  const up = new THREE.Vector3(0, 1, 0);
  const branch = (from: Vec, to: Vec) => {
    const a = new THREE.Vector3(...from);
    const b = new THREE.Vector3(...to);
    const dir = b.clone().sub(a);
    const material = kit.light("steel", 0.6, 1);
    const mesh = kit.mesh(tube, material, false);
    mesh.quaternion.setFromUnitVectors(up, dir.clone().normalize());
    const length = dir.length();
    return (grow: number, color: Ink, power: number, radius: number, opacity = 1) => {
      mesh.visible = grow > 0.001 && opacity > 0.01;
      mesh.position.copy(a).addScaledVector(dir, grow / 2);
      mesh.scale.set(radius, length * grow, radius);
      material.color.copy(ink(color, power));
      material.opacity = opacity;
    };
  };
  const off = (v: Vec, dy: number, dx = 0): Vec => [v[0] + dx, v[1] + dy, v[2] - 0.12];
  const leafEdges = LEAVES.map((leaf, i) => {
    const parent = INNER[Math.floor(i / 2)]!;
    return branch(off(leaf, 0.85), off(parent, -0.66, i % 2 ? 0.4 : -0.4));
  });
  const innerEdges = INNER.map((node, i) =>
    branch(off(node, 0.66), off(ROOT, -0.58, i ? 0.7 : -0.7)),
  );
  const fakeEdge = branch(off(FAKE, 0.62), off(LEAVES[1]!, -0.66, 0.34));

  const sparks = Array.from({ length: 4 }, () =>
    kit.mesh(kit.keep(new THREE.SphereGeometry(0.1, 16, 12)), kit.light("amber", 3.2, 1), false),
  );

  const scan = kit.mesh(kit.sharpBox, kit.light("mint", 2, 0.5), false);

  const rootLabel = kit.label({ px: 13, anchor: [0.5, 0] });
  const innerLabel = kit.label({ px: 12 });
  const siblingLabel = kit.label({ px: 12 });
  const attackerLabel = kit.label({ px: 13 });
  const normalLabel = kit.label({ px: 11, minor: true });
  const fakeLabel = kit.label({ px: 14, anchor: [0, 0.5] });

  const amber = ink("amber");
  const steel = ink("steel");
  const pale = ink("white", 0.62);
  const red = ink("red");
  const c = new THREE.Color();

  const paintGrid = (
    boxes: Boxes,
    at: Vec,
    bytes: number,
    grow: number,
    split: number,
    color: (i: number) => THREE.Color,
    lift = 0,
  ) => {
    const rows = Math.ceil(bytes / 8);
    for (let i = 0; i < boxes.count; i++) {
      const k = i < bytes ? outBack(clamp01(grow * 1.9 - (i / bytes) * 0.9)) : 0;
      if (k <= 0.001) {
        boxes.hide(i);
        continue;
      }
      const [x, y] = byteAt(i, rows, split);
      const s = BYTE * 0.84 * k;
      boxes.set(i, at[0] + x, at[1] + y + lift, at[2], s, s, s * 1.5, color(i));
    }
    boxes.commit();
  };

  return {
    shots: [
      { t: 0, at: [0, 4.3, 0], yaw: -0.22, pitch: 0.1, w: 11, h: 8.6 },
      { t: T.path, at: [2.3, 4.2, 0], yaw: 0.12, pitch: 0.1, w: 14.5, h: 8.8 },
      { t: T.twin, at: [-1.2, 3.5, 0], yaw: -0.2, pitch: 0.06, w: 7.4, h: 5.6 },
      { t: T.phantom, at: [-0.7, 2.7, 0], yaw: 0.2, pitch: 0.05, w: 8.4, h: 7.2 },
      { t: T.verdict, at: [2.3, 3.8, 0], yaw: 0.1, pitch: 0.08, w: 14.5, h: 9.6 },
    ],
    pose(t, bip54, size, clock) {
      const exact = size === 64;
      const banned = bip54 && exact;
      const snap = T.twin + 4.4;
      const removed = banned && t > snap;
      const beat = 0.5 + 0.5 * Math.sin(clock * 3);

      // Build, bottom up.
      LEAVES.forEach((at, i) => {
        const grow = seg(t, 0.4 + i * 0.35, 1.9 + i * 0.35);
        const target = i === 1;
        const bytes = target ? size : LEAF_SIZES[i]!;
        const revealed = target ? smooth(seg(t, T.twin, T.twin + 1)) : 0;
        if (target && removed) {
          for (let b = 0; b < leaves[i]!.count; b++) leaves[i]!.hide(b);
          leaves[i]!.commit();
          return;
        }
        const split = target && exact ? 0.055 * revealed : 0;
        paintGrid(leaves[i]!, at, bytes, grow, split, (b) => {
          if (!target) return c.copy(pale).multiplyScalar(0.55 + rand(b + i * 99) * 0.45);
          const half = b % 8 < 4;
          c.copy(pale).multiplyScalar(0.55 + rand(b) * 0.45);
          const tone = b >= 64 ? steel : exact ? (half ? amber : red) : steel;
          return c.lerp(tone, revealed);
        });
        if (!target) return;
      });

      const blast = t - snap;
      for (let i = 0; i < shards.count; i++) {
        if (!removed || blast > 2.6 || i >= size) {
          shards.hide(i);
          continue;
        }
        const [x, y] = byteAt(i, 8, 0.055);
        const s = BYTE * 0.84 * (1 - blast / 2.6);
        const at = LEAVES[1]!;
        shards.set(
          i,
          at[0] + x + (rand(i) - 0.5) * 3.4 * blast,
          Math.max(s / 2, at[1] + y + (1 + rand(i + 7) * 2.4) * blast - 3.6 * blast * blast),
          at[2] + (rand(i + 31) - 0.2) * 3.4 * blast,
          s,
          s,
          s,
          red,
          blast * 6 * rand(i),
          blast * 5,
          0,
        );
      }
      shards.commit();

      INNER.forEach((at, i) => {
        const grow = seg(t, 3 + i * 0.3, 4.4 + i * 0.3);
        paintGrid(inner[i]!, at, 64, grow, 0.055, (b) =>
          c.copy(b % 8 < 4 ? amber : steel).multiplyScalar(0.7 + rand(b + i * 64) * 0.4),
        );
      });
      const rootGrow = seg(t, 5.4, 6.6);
      for (let i = 0; i < 32; i++) {
        const k = outBack(clamp01(rootGrow * 1.9 - (i / 32) * 0.9));
        if (k <= 0.001) {
          root.hide(i);
          continue;
        }
        const s = BYTE * 0.92 * k;
        c.copy(amber).multiplyScalar(1.05 + rand(i) * 0.4);
        root.set(i, ROOT[0] + ((i % 16) - 7.5) * BYTE * 1.35, ROOT[1] + (i < 16 ? 0.1 : -0.1), 0, s, s, s, c);
      }
      root.commit();
      header.scale.x = 4.6 * smooth(seg(t, 4.8, 5.8)) + 0.001;

      // Branches. During "path" and "verdict" the proof lights up.
      const path = smooth(seg(t, T.path + 1, T.path + 3)) * (1 - seg(t, T.twin, T.twin + 0.8));
      const forged = smooth(seg(t, T.phantom + 3, T.phantom + 5.4));
      const fooled = exact && !bip54;
      const forgedPath = fooled ? forged : 0;
      leafEdges.forEach((edge, i) => {
        const grow = inOut(seg(t, 2.2 + i * 0.15, 3.4 + i * 0.15));
        const honestLit = i === 2 ? path : 0;
        const badLit = i === 1 ? forgedPath : 0;
        const hidden = i === 1 && removed;
        edge(
          hidden ? 0 : grow,
          badLit > 0.3 ? "red" : honestLit > 0.3 ? "amber" : "slate",
          0.8 + honestLit * 1.5 + badLit * 1.3,
          0.03 + (honestLit + badLit) * 0.025,
        );
      });
      innerEdges.forEach((edge, i) => {
        const grow = inOut(seg(t, 4.5 + i * 0.15, 5.6 + i * 0.15));
        const honestLit = i === 1 ? path : 0;
        const badLit = i === 0 ? forgedPath : 0;
        edge(
          grow,
          badLit > 0.3 ? "red" : honestLit > 0.3 ? "amber" : "slate",
          0.8 + honestLit * 1.5 + badLit * 1.3,
          0.03 + (honestLit + badLit) * 0.025,
        );
      });

      // Sparks run up the verified path.
      const route: Vec[] = path > 0.2 ? [LEAVES[2]!, INNER[1]!, ROOT] : [FAKE, LEAVES[1]!, INNER[0]!, ROOT];
      const lit = path > 0.2 ? path : forgedPath;
      sparks.forEach((spark, i) => {
        spark.visible = lit > 0.6;
        if (!spark.visible) return;
        const k = ((clock * 0.28 + i / sparks.length) % 1) * (route.length - 1);
        const s = Math.min(route.length - 2, Math.floor(k));
        const a = route[s]!;
        const b = route[s + 1]!;
        spark.position.set(mix(a[0], b[0], k - s), mix(a[1], b[1], k - s), 0.42);
        (spark.material as THREE.MeshBasicMaterial).color.copy(ink(path > 0.2 ? "amber" : "red", 3));
      });

      // A tree node slides down over the transaction: same 64 bytes.
      const slide = inOut(seg(t, T.twin + 1.3, T.twin + 3.2));
      const ghostOn = slide > 0 && t < T.phantom && !removed;
      const miss = exact ? 0 : 1;
      for (let i = 0; i < 64; i++) {
        if (!ghostOn) {
          ghost.hide(i);
          continue;
        }
        const [x, y] = byteAt(i, 8, 0.055);
        const from = INNER[0]!;
        const to = LEAVES[1]!;
        const match = exact ? pulse(t, T.twin + 3.1, T.twin + 4.4) : 0;
        c.copy(i % 8 < 4 ? amber : steel).multiplyScalar(0.9 + match * 1.8);
        ghost.set(
          i,
          mix(from[0], to[0], slide) + x + miss * slide * Math.sin(clock * 14) * 0.03,
          mix(from[1], to[1], slide) + y,
          0.3 + Math.sin(slide * Math.PI) * 0.9,
          BYTE * 0.9,
          BYTE * 0.9,
          BYTE * 0.5,
          c,
        );
      }
      ghost.commit();

      // BIP54 size check.
      const scanning = bip54 ? seg(t, T.twin + 2.4, T.twin + 4.4) : 0;
      scan.visible = scanning > 0 && scanning < 1;
      scan.position.set(LEAVES[1]![0], mix(3.9, 1.1, scanning), 0);
      scan.scale.set(2, 0.05, 1.2);

      // The phantom payment.
      const appear = seg(t, T.phantom + 0.8, T.phantom + 2.6);
      const tries = exact;
      const fades = bip54 ? 1 - smooth(seg(t, T.phantom + 3.2, T.phantom + 4.6)) : 1;
      const drop = bip54 ? outCubic(seg(t, T.phantom + 3.2, T.phantom + 4.6)) * 0.5 : 0;
      paintGrid(
        fake,
        [FAKE[0], FAKE[1] + 0.35 - drop, FAKE[2]],
        64,
        tries ? appear * fades : 0,
        0,
        (b) => c.copy(red).multiplyScalar(0.7 + rand(b + 5) * 0.5 + (fooled ? beat * 0.35 : 0)),
      );
      const reach = inOut(seg(t, T.phantom + 2, T.phantom + 3));
      fakeEdge(
        tries ? (bip54 ? reach * 0.55 * fades : reach) : 0,
        "red",
        1.5 + forgedPath,
        0.045,
        bip54 ? fades : 1,
      );

      // Wallet.
      const walletIn = outCubic(seg(t, T.path, T.path + 1.4));
      phone.position.x = PHONE[0] + (1 - walletIn) * 7;
      phone.position.y = PHONE[1] + Math.sin(clock * 0.9) * 0.05;
      const told = t > T.verdict + 2.5;
      const map = told ? (fooled ? screens.fooled : screens.safe) : screens.waiting;
      if (screenMaterial.map !== map) screenMaterial.map = map;

      // Words.
      rootLabel.set("Merkle root, in the block header", "amber", ROOT[0], ROOT[1] + 0.72, 0, seg(t, 6.2, 7));
      const closeUp = smooth(seg(t, T.twin, T.twin + 1)) * (1 - seg(t, T.phantom, T.phantom + 0.8));
      innerLabel.set(
        "Tree node\n32 + 32 = 64 bytes",
        "amber",
        INNER[0]![0] - 0.1,
        INNER[0]![1] + 1.02,
        0.3,
        Math.max(seg(t, 4.4, 5) * (1 - seg(t, T.path, T.path + 0.6)), closeUp),
      );
      siblingLabel.set("The only data the phone needs", "amber", 3.3, 6.35, 0.2, path);
      normalLabel.set("Ordinary transactions", "steel", 2.6, 1.35, 0.2, seg(t, 2.6, 3.4) * (1 - seg(t, T.twin, T.twin + 0.8)));
      const leafOn = seg(t, T.twin + 0.6, T.twin + 1.4);
      attackerLabel.set(
        removed
          ? "64 bytes: invalid\nThe block is rejected"
          : exact
            ? ghostOn && slide >= 1
              ? "Perfect match\n64 = 64"
              : "Attacker's transaction\n64 bytes"
            : `Attacker's transaction\n${size} bytes: no match`,
        removed ? "mint" : exact ? "red" : "steel",
        LEAVES[1]![0] - 1.45,
        LEAVES[1]![1] - 1.3,
        0.4,
        leafOn * (1 - seg(t, T.verdict, T.verdict + 1)),
      );
      fakeLabel.set(
        bip54 ? "No path to the root" : "Fake payment: 1,000 BTC\nNever in the block",
        bip54 ? "mint" : "red",
        FAKE[0] + (bip54 ? -0.9 : 0.95),
        FAKE[1] + 0.35,
        0.7,
        tries ? seg(t, T.phantom + 2.4, T.phantom + 3.2) * (bip54 ? 1 - seg(t, T.verdict + 1, T.verdict + 2) : 1) : 0,
      );
    },
  };
}
