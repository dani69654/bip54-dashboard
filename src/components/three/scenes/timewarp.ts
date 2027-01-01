import * as THREE from "three";
import {
  FLOOD_AT,
  PERIODS,
  PERIOD_AT,
  PERIOD_LEN,
  formatDays,
  formatDifficulty,
  simulate,
} from "@/lib/attacks/timewarp";
import { ink, type Kit, type Scene3D } from "../kit";
import { clamp01, inOut, mix, outBack, outCubic, pulse, rand, seg, smooth } from "../math";

const UNIT = 0.185; // world units per day, the same in both worlds
const DAYS = 84;
const LANE = 1.75;
const PER = 12; // cubes per period
const CUBE = 0.32;
const FLOOD = 150;
const TOWER = 3;

const laneZ = (p: number) => (p - (PERIODS - 1) / 2) * LANE;

/**
 * Left to right is calendar time, one lane per difficulty period. Blocks drop
 * where they are really mined, then slide to the date written inside them. The
 * slab underneath is the length the network measures.
 */
export function buildTimewarp(kit: Kit): Scene3D {
  const X0 = -8.2;
  const TOWER_X = X0 - 2.1;
  const weeks = kit.boxes(14, { sharp: true, glow: 0.2 });
  weeks.mesh.castShadow = false;
  const cubes = kit.boxes(PERIODS * PER, { glow: 0.5 });
  const slabs = kit.boxes(PERIODS, { sharp: true, glow: 0.55, opacity: 0.55 });
  const truth = kit.boxes(PERIODS, { sharp: true, glow: 1.1 });
  const towers = kit.boxes(PERIODS, { glow: 0.55 });
  const bases = kit.boxes(PERIODS, { glow: 0.02 });
  const flood = kit.boxes(FLOOD, { glow: 0.5 });
  slabs.mesh.castShadow = false;
  truth.mesh.castShadow = false;

  const now = kit.mesh(kit.sharpBox, kit.light("amber", 1.5, 0.5), false);
  const walls = Array.from({ length: PERIODS }, () =>
    kit.mesh(kit.sharpBox, kit.light("mint", 1, 0.3), false),
  );
  const nowLabel = kit.label({ px: 14, anchor: [0.5, 0] });
  const spanLabels = Array.from({ length: PERIODS }, () => kit.label({ px: 13 }));
  const towerLabels = Array.from({ length: PERIODS }, () => kit.label({ px: 12 }));
  const dayLabels = Array.from({ length: 7 }, () => kit.label({ px: 11, minor: true }));
  const towerTitle = kit.label({ px: 12, minor: true });
  const wallLabel = kit.label({ px: 13, anchor: [0.5, 0] });

  const amber = ink("amber");
  const hot = ink("amber", 2.2);
  const red = ink("red");
  const mint = ink("mint");
  const slate = ink("slate", 0.7);
  const faint = ink("slate", 0.35);
  const c = new THREE.Color();

  return {
    shots: [
      { t: 0, at: [-6.9, 1.6, -3.6], yaw: 0.12, pitch: 0.34, w: 10, h: 6.4 },
      { t: 8, at: [-5.4, 1.5, -2.9], yaw: 0.3, pitch: 0.42, w: 12, h: 7 },
      { t: 14.5, at: [-4.4, 1.2, -1.4], yaw: 0.36, pitch: 0.5, w: 14.5, h: 8 },
      { t: 20.5, at: [-2.2, 0.5, 0.5], yaw: 0.2, pitch: 0.6, w: 21, h: 12.6 },
      { t: FLOOD_AT, at: [-1.9, 0.7, 0.8], yaw: -0.1, pitch: 0.46, w: 23.5, h: 12 },
    ],
    pose(t, bip54, lie) {
      const sim = simulate(bip54, lie);
      const x = (day: number) => X0 + day * UNIT;
      const attack = lie > 0;
      const front = laneZ(PERIODS - 1) + 2.6;

      // Calendar: one line every two weeks.
      for (let i = 0; i < weeks.count; i++) {
        const day = i * 7;
        if (day > DAYS) {
          weeks.hide(i);
          continue;
        }
        const major = i % 2 === 0;
        weeks.set(i, x(day), 0.006, 0, major ? 0.035 : 0.015, 0.012, LANE * PERIODS + 0.6, major ? slate : faint);
      }
      weeks.commit();
      dayLabels.forEach((label, i) => {
        const day = i * 14;
        label.set(`Day ${day}`, "slate", x(day), 0.05, front);
      });

      let current = 0;
      let wallShown = false;
      let wallLabelOn = 0;
      for (let p = 0; p < PERIODS; p++) {
        const period = sim.periods[p]!;
        const at = PERIOD_AT[p]!;
        const len = PERIOD_LEN[p]!;
        const z = laneZ(p);
        if (t >= at) current = p;
        const mined = at + 0.5;
        const stream = len * 0.62;
        const wallX = p > 0 ? x(sim.periods[p - 1]!.last - 2 / 24) : X0;

        for (let i = 0; i < PER; i++) {
          const id = p * PER + i;
          const isLast = i === PER - 1;
          const share = (i + 0.5) / PER;
          const born = mined + share * stream;
          const k = seg(t, born, born + 0.35);
          if (k <= 0) {
            cubes.hide(id);
            continue;
          }
          const realX = x(period.real + (isLast ? 1 : share) * period.duration);
          // Claimed dates: a pile at the period's first timestamp, then the last block.
          const honestSpread = (1 - lie / 100) * share * period.duration;
          const pile = x(period.first + honestSpread) + CUBE * (0.6 + (attack ? (i % 2) * 1.05 : 0));
          const claimedX = isLast ? x(period.last) - CUBE * 0.2 : Math.min(pile, x(period.last));
          const claimedY = isLast || !attack ? CUBE / 2 : CUBE * (0.5 + Math.floor((i % 6) / 2) * 1.04);
          const claimedZ = isLast || !attack ? 0 : (Math.floor(i / 6) - 0.5) * CUBE * 1.06;
          const jump = inOut(seg(t, born + 0.42, born + 1.25));
          const flying = jump > 0 && jump < 1;
          const travel = Math.abs(realX - claimedX);
          const size = CUBE * outBack(k) * (isLast ? 1.18 : 1);
          const settled = isLast ? 1 : jump;
          if (isLast) c.copy(hot);
          else if (attack && !bip54 && p > 0) c.copy(amber).lerp(red, settled);
          else c.copy(amber).lerp(bip54 && p > 0 && attack ? mint : amber, settled * 0.75);
          if (flying) c.multiplyScalar(1.6);
          cubes.set(
            id,
            mix(realX, claimedX, jump),
            mix(CUBE / 2 + (1 - outCubic(k)) * 2.4, claimedY, jump) +
              Math.sin(jump * Math.PI) * Math.min(2.2, 0.3 + travel * 0.28),
            z + mix(0, claimedZ, jump),
            size,
            size,
            size,
            c,
            0,
            0,
            flying ? jump * Math.PI * (travel > 1 ? 2 : 0) : 0,
          );
        }

        // What the network measures, and what really happened.
        const measured = mined + stream + 0.5;
        const grow = smooth(seg(t, measured, measured + 0.9));
        const fooled = period.claimed > period.duration * 1.1;
        const spanW = Math.max(0.02, (period.last - period.first) * UNIT * grow);
        if (grow > 0) {
          slabs.set(p, x(period.first) + spanW / 2, 0.05, z, spanW, 0.09, LANE * 0.62, fooled ? red : mint);
        } else slabs.hide(p);
        const real = clamp01(seg(t, mined, mined + stream));
        const realW = Math.max(0.03, period.duration * UNIT * real);
        if (real > 0) truth.set(p, x(period.real) + realW / 2, 0.11, z + LANE * 0.38, realW, 0.05, 0.07, amber);
        else truth.hide(p);

        const latest = t < (PERIOD_AT[p + 1] ?? FLOOD_AT) + 0.8;
        const labelOn = grow * (latest ? 1 : 0);
        spanLabels[p]!.set(
          labelOn > 0
            ? `Network measures ${formatDays(period.claimed)}\nIt really took ${formatDays(period.duration)}`
            : "",
          fooled ? "red" : "mint",
          x((period.first + period.last) / 2),
          0,
          z + 1.55, // in front of the lane, so it never hides the blocks
          labelOn,
        );

        // Difficulty used for this period.
        const rise = outCubic(seg(t, at, at + 0.9));
        const height = Math.max(0.05, TOWER * period.difficulty);
        bases.set(p, TOWER_X, 0.04, z, 1.02, 0.08, 1.02, slate);
        if (rise > 0) {
          const before = p > 0 ? sim.periods[p - 1]!.difficulty : period.difficulty;
          const h = mix(Math.max(0.05, TOWER * before), height, rise);
          c.copy(period.difficulty > 0.9 ? (bip54 ? mint : amber) : red);
          towers.set(p, TOWER_X, 0.08 + h / 2, z, 0.74, h, 0.74, c);
          const showTower = t < at + 6.6 || p === PERIODS - 1 || p % 2 === 0;
          towerLabels[p]!.set(
            showTower ? formatDifficulty(period.difficulty) : "",
            period.difficulty > 0.9 ? (bip54 ? "mint" : "amber") : "red",
            TOWER_X,
            h + 0.42,
            z,
            rise,
          );
        } else {
          towers.hide(p);
          towerLabels[p]!.set("", "amber", 0, 0, 0);
        }

        // BIP54: the two-hour wall at the previous period's last block.
        const wall = walls[p]!;
        const wallOn =
          bip54 && attack && p > 0 ? smooth(seg(t, at, at + 0.7)) : 0;
        wall.visible = wallOn > 0;
        if (wallOn > 0) {
          const active = t < at + len;
          let hit = 0;
          for (let i = 0; i < PER - 1; i++) {
            const born = mined + ((i + 0.5) / PER) * stream;
            hit = Math.max(hit, pulse(t, born + 0.85, born + 1.5));
          }
          const wallH = 2 * wallOn;
          wall.position.set(wallX, wallH / 2, z);
          wall.scale.set(0.06, wallH, LANE * 0.9);
          const material = wall.material as THREE.MeshBasicMaterial;
          material.color.copy(mint).multiplyScalar(1 + hit * 1.6);
          material.opacity = active ? 0.34 + hit * 0.35 : 0.16;
          if (active) {
            wallShown = true;
            wallLabelOn = wallOn;
            wallLabel.set("No further back than 2 hours", "mint", wallX, 4.6, z, wallLabelOn);
          }
        }
      }
      if (!wallShown) wallLabel.set("", "mint", 0, 0, 0);
      cubes.commit();
      slabs.commit();
      truth.commit();
      towers.commit();
      bases.commit();
      towerTitle.set(
        "Difficulty",
        "steel",
        TOWER_X,
        0.05,
        laneZ(PERIODS - 1) + 1.3,
        t < FLOOD_AT ? 1 : 0.6,
      );

      // Real time.
      const period = sim.periods[current]!;
      const progress = seg(t, PERIOD_AT[current]! + 0.5, PERIOD_AT[current]! + 0.5 + PERIOD_LEN[current]! * 0.62);
      const day = period.real + period.duration * progress;
      now.position.set(x(day), 1.75, laneZ(current));
      now.scale.set(0.035, 3.5, LANE * 0.9);
      const nowOn = 1 - seg(t, FLOOD_AT - 0.5, FLOOD_AT);
      now.visible = nowOn > 0;
      (now.material as THREE.MeshBasicMaterial).opacity = 0.45 * nowOn;
      nowLabel.set(`Real time: day ${Math.round(day)}`, "amber", x(day), 3.65, laneZ(current), nowOn);

      // Finale: blocks at the rate the final difficulty allows.
      const since = t - FLOOD_AT;
      const rate = Math.min(1, 0.011 / Math.max(0.0095, sim.finalDifficulty));
      const count = rate > 0.1 ? Math.round(FLOOD * rate) : 4;
      const gap = 6 / count;
      const end = x(sim.finalDay);
      for (let i = 0; i < FLOOD; i++) {
        const k = i < count ? seg(since, i * gap, i * gap + 0.8) : 0;
        if (k <= 0) {
          flood.hide(i);
          continue;
        }
        const busy = count > 10;
        const ring = Math.sqrt(rand(i + 300)) * 2.5;
        const angle = i * 2.39996;
        const px = busy ? end + 2.9 + Math.cos(angle) * ring : end - 1.4 + i * 0.9;
        const pz = busy
          ? laneZ(PERIODS - 1) - 1.9 + Math.sin(angle) * ring
          : laneZ(PERIODS - 1) - 1.6;
        const layer = busy ? (1 - ring / 2.5) * 2.6 * rand(i) : 0;
        const fall = 1 - outCubic(k);
        const s = busy ? 0.3 : 0.46;
        c.copy(busy ? red : bip54 ? mint : amber);
        if (k < 1) c.multiplyScalar(1.8);
        flood.set(i, px, s / 2 + layer + fall * 6, pz, s, s, s, c, fall * 2, fall * 3 + rand(i), 0);
      }
      flood.commit();
    },
  };
}
