import * as THREE from "three";
import { T, needsScan } from "@/lib/attacks/duplicate";
import { ink, type Ink, type Kit, type Scene3D } from "../kit";
import { inOut, mix, outBack, outCubic, pulse, rand, seg, smooth } from "../math";

const COLS = 12;
const ROWS = 7;
const PITCH = 0.92;
const WALL_Z = -2;
const COINS = 12;

const lockerAt = (col: number, row: number): [number, number] => [
  (col - (COLS - 1) / 2) * PITCH,
  0.62 + row * PITCH,
];

const SHARED: [number, number] = [4, 3]; // the locker both 2010 coinbases map to
const OTHERS: [number, number][] = [
  [7, 5], [9, 2], [2, 5], [6, 1], [10, 4], [8, 3], [1, 2], [5, 5], [9, 5], [3, 1], [7, 2],
];

/** The unspent set as a wall of lockers. A transaction ID picks the door. */
export function buildDuplicate(kit: Kit): Scene3D {
  const wall = kit.boxes(COLS * ROWS, { glow: 0.12 });
  const handles = kit.boxes(COLS * ROWS, { sharp: true, glow: 0.3 });
  const debris = kit.boxes(80, { glow: 1 });

  const frame = kit.mesh(kit.unitBox, kit.metal("coal"));
  frame.scale.set(COLS * PITCH + 0.5, ROWS * PITCH + 0.5, 0.5);
  frame.position.set(0, 0.16 + (ROWS * PITCH) / 2, WALL_Z - 0.42);

  const disc = kit.keep(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 48));
  const rim = kit.keep(new THREE.TorusGeometry(0.42, 0.045, 12, 48));
  const mark = kit.sharpBox;
  const coins = Array.from({ length: COINS }, () => {
    const group = new THREE.Group();
    const body = kit.metal("amber", 0.35);
    const edge = kit.metal("amber", 0.9);
    const face = kit.mesh(disc, body);
    face.rotation.x = Math.PI / 2;
    const ring = kit.mesh(rim, edge);
    group.add(face, ring);
    // A plain "B" built from bars, on both faces.
    const engraving = kit.metal("white", 0.25);
    for (const side of [1, -1]) {
      const bars: [number, number, number, number][] = [
        [-0.1, 0, 0.055, 0.36],
        [0.01, 0.155, 0.2, 0.05],
        [0.02, 0, 0.22, 0.05],
        [0.01, -0.155, 0.2, 0.05],
        [0.12, 0.08, 0.05, 0.13],
        [0.14, -0.08, 0.05, 0.13],
      ];
      for (const [x, y, w, h] of bars) {
        const bar = kit.mesh(mark, engraving, false);
        bar.scale.set(w, h, 0.03);
        bar.position.set(x * side, y, 0.07 * side);
        group.add(bar);
      }
    }
    kit.root.add(group);
    return { group, body, edge };
  });

  const beam = kit.mesh(kit.sharpBox, kit.light("red", 2.4, 0.55), false);
  const stamp = kit.mesh(kit.unitBox, kit.metal("mint", 0.7));

  const coinLabel = kit.label({ px: 13 });
  const secondLabel = kit.label({ px: 13 });
  const lockerLabel = kit.label({ px: 13, anchor: [0.5, 0] });
  const scanLabel = kit.label({ px: 14, anchor: [0.5, 0] });
  const stampLabel = kit.label({ px: 13, anchor: [0.5, 0] });

  const coal = ink("coal", 1.5);
  const slate = ink("slate");
  const amber = ink("amber");
  const red = ink("red");
  const mint = ink("mint");
  const c = new THREE.Color();
  const [sx, sy] = lockerAt(...SHARED);

  const place = (
    i: number,
    from: [number, number, number],
    to: [number, number],
    k: number,
    scale = 1,
    spin = 0,
  ) => {
    const coin = coins[i]!;
    coin.group.visible = k > 0 && scale > 0.01;
    const e = inOut(k);
    coin.group.position.set(
      mix(from[0], to[0], e),
      mix(from[1], to[1], e) + Math.sin(e * Math.PI) * 0.7,
      mix(from[2], WALL_Z + 0.5, e),
    );
    coin.group.rotation.set(0, (1 - e) * Math.PI * 4 + spin, 0);
    coin.group.scale.setScalar(scale * mix(1.5, 0.82, e) * outBack(Math.min(1, k * 5)));
  };

  return {
    shots: [
      { t: 0, at: [-0.4, 3, -1], yaw: -0.32, pitch: 0.08, w: 10.5, h: 6.6 },
      { t: T.clash, at: [-1.1, 3.1, -1], yaw: 0.16, pitch: 0.06, w: 7.6, h: 5.4 },
      { t: T.patch, at: [0, 3.3, -1], yaw: 0.3, pitch: 0.1, w: 12.4, h: 7.6 },
      { t: T.future, at: [0, 3.5, -1], yaw: -0.24, pitch: 0.08, w: 12.6, h: 8 },
      { t: T.forever, at: [0, 3.5, -1], yaw: 0.14, pitch: 0.12, w: 13, h: 8.2 },
    ],
    pose(t, bip54, height, clock) {
      const scan = needsScan(bip54, height);
      const start: [number, number, number] = [-3.6, 1.6, 3.4];
      const hit = T.clash + 4.6;

      // First 2010 coin.
      const first = seg(t, 1.6, 5);
      const crushed = t > hit;
      place(0, start, [sx, sy], first, crushed ? 0 : 1);
      coins[0]!.group.visible = first > 0 && !crushed;
      coinLabel.set(
        "Block 91,722\n50 BTC",
        "amber",
        coins[0]!.group.position.x,
        coins[0]!.group.position.y - 1.05,
        coins[0]!.group.position.z + 0.3,
        seg(t, 1.8, 2.4) * (1 - seg(t, 4.4, 5)),
      );

      // The identical second coinbase.
      const second = seg(t, T.clash + 1, hit);
      place(1, [3.4, 1.8, 3.4], [sx, sy], second);
      coins[1]!.group.visible = second > 0;
      coins[1]!.edge.emissiveIntensity = 0.9 + pulse(t, hit - 0.3, hit + 1.4) * 2;
      secondLabel.set(
        "Block 91,880\nSame bytes, same ID",
        "red",
        coins[1]!.group.position.x,
        coins[1]!.group.position.y - 1.05,
        coins[1]!.group.position.z + 0.3,
        seg(t, T.clash + 1.2, T.clash + 1.8) * (1 - seg(t, hit - 0.3, hit)),
      );

      // Old coin breaks apart.
      const blast = t - hit;
      for (let i = 0; i < debris.count; i++) {
        if (blast <= 0 || blast > 3.4) {
          debris.hide(i);
          continue;
        }
        const a = rand(i) * Math.PI * 2;
        const speed = 0.8 + rand(i + 12) * 2.6;
        const s = (0.05 + rand(i + 2) * 0.13) * (1 - blast / 3.4);
        c.copy(amber).lerp(red, Math.min(1, blast)).multiplyScalar(1.5);
        debris.set(
          i,
          sx + Math.cos(a) * speed * blast * 0.8,
          Math.max(s / 2, sy + Math.sin(a) * speed * blast * 0.7 + blast - 2.1 * blast * blast),
          WALL_Z + 0.6 + (0.6 + rand(i + 40) * 2.2) * blast,
          s,
          s,
          s,
          c,
          blast * 7 * rand(i),
          blast * 5,
          0,
        );
      }
      debris.commit();

      lockerLabel.set(
        crushed ? "50 BTC destroyed" : "Locker e3bf3d07…",
        crushed ? "red" : "steel",
        sx,
        sy + 0.72,
        WALL_Z + 0.5,
        crushed
          ? seg(t, hit + 0.3, hit + 0.8) * (1 - seg(t, T.patch, T.patch + 0.8))
          : seg(t, 3.6, 4.4),
      );

      // BIP34 era: distinct coins, distinct lockers.
      for (let i = 0; i < 5; i++) {
        const at = T.patch + 0.8 + i * 0.9;
        place(2 + i, [(i - 2) * 1.5, 1.2, 4], lockerAt(...OTHERS[i]!), seg(t, at, at + 1.9));
      }

      // Around block 1,983,702 and beyond: one coin, then a steady stream.
      const pace = scan ? 2.9 : 1.15;
      const futureAt = (i: number) =>
        i === 0 ? T.future + 1.2 : T.forever + 0.4 + (i - 1) * pace;
      const flight = scan ? 2.5 : 1.7;
      for (let i = 0; i < 5; i++) {
        const at = futureAt(i);
        // Under BIP30 the coin has to wait for the search to finish.
        const wait = scan ? (i === 0 ? 4.4 : 1.5) : i === 0 ? 2.6 : 0;
        const k = t < at ? 0 : Math.max(0.12 * seg(t, at, at + 0.5), seg(t, at + wait, at + wait + flight));
        place(7 + i, [0, 2, 4.2], lockerAt(...OTHERS[5 + i]!), k > 0.12 ? k : k > 0 ? 0.0001 + k * 0.02 : 0);
        coins[7 + i]!.group.visible = k > 0;
        if (k > 0 && k <= 0.12) {
          coins[7 + i]!.group.scale.setScalar(1.5 * outBack(k / 0.12));
          coins[7 + i]!.group.rotation.y = clock * 1.4;
        }
        coins[7 + i]!.edge.emissive.copy(bip54 ? mint : amber);
        coins[7 + i]!.edge.color.copy(bip54 ? mint : amber);
      }

      // BIP54: height − 1 is stamped into the coinbase.
      const stampK = bip54 ? seg(t, T.future + 1.9, T.future + 2.6) : 0;
      const stampOut = bip54 ? seg(t, T.future + 3, T.future + 3.7) : 0;
      stamp.visible = stampK > 0 && stampOut < 1;
      stamp.scale.set(1.1, 0.3, 0.9);
      stamp.position.set(
        0,
        mix(mix(5.2, 2.85, outCubic(stampK)), 5.4, smooth(stampOut)),
        coins[7]!.group.position.z,
      );
      stampLabel.set(
        `nLockTime = ${(height - 1).toLocaleString("en-US")}`,
        "mint",
        0,
        stamp.position.y + 0.4,
        coins[7]!.group.position.z,
        bip54 ? stampK * (1 - seg(t, T.future + 5, T.future + 5.8)) : 0,
      );

      // BIP30 search: the beam crosses every locker for every transaction.
      const scanFrom = futureAt(0) + 0.8;
      const scanning = scan && t > scanFrom;
      const sweep = scanning ? ((t - scanFrom) * (t > T.forever ? 0.95 : 0.55)) % 1 : 0;
      const beamX = (sweep - 0.5) * COLS * PITCH;
      beam.visible = scanning;
      beam.position.set(beamX, 0.16 + (ROWS * PITCH) / 2, WALL_Z + 0.35);
      beam.scale.set(0.06, ROWS * PITCH + 0.2, 0.35);
      const scanInk: Ink = scan ? "red" : bip54 ? "mint" : "steel";
      scanLabel.set(
        scan ? "Duplicate check on, every block" : bip54 ? "No duplicate check needed" : "Duplicate check still off",
        scanInk,
        0,
        ROWS * PITCH + 0.72,
        WALL_Z,
        seg(t, scanFrom, scanFrom + 0.7),
      );

      // Lockers.
      for (let row = 0; row < ROWS; row++) {
        for (let col = 0; col < COLS; col++) {
          const i = row * COLS + col;
          const [x, y] = lockerAt(col, row);
          const shared = col === SHARED[0] && row === SHARED[1];
          const wake = outCubic(seg(t, 0.1 + (col + row) * 0.05, 0.8 + (col + row) * 0.05));
          let push = 0;
          c.copy(coal).lerp(slate, rand(i) * 0.35);
          if (shared) {
            const fill = smooth(seg(t, 4.2, 5));
            c.lerp(amber, fill * 0.55);
            const shock = pulse(t, hit - 0.1, hit + 2.2);
            c.lerp(red, shock);
            c.multiplyScalar(1 + shock);
            push = shock * 0.12;
          }
          OTHERS.forEach(([oc, or], n) => {
            if (oc !== col || or !== row || n >= 10) return;
            const coin = coins[2 + n];
            if (!coin) return;
            const near =
              coin.group.visible &&
              Math.abs(coin.group.position.z - (WALL_Z + 0.5)) < 0.05;
            if (near) c.lerp(n >= 5 && bip54 ? mint : amber, 0.5);
          });
          if (scanning) {
            const glow = Math.max(0, 1 - Math.abs(x - beamX) / 1.3) * (x <= beamX + 0.2 ? 1 : 0.25);
            c.lerp(red, glow * 0.85);
            c.multiplyScalar(1 + glow * 0.7);
            push = Math.max(push, glow * 0.14);
          }
          wall.set(i, x, y, WALL_Z + push, 0.84 * wake, 0.84 * wake, 0.42, c);
          handles.set(i, x + 0.28 * wake, y, WALL_Z + 0.23 + push, 0.05, 0.18 * wake, 0.05, slate);
        }
      }
      wall.commit();
      handles.commit();
    },
  };
}
