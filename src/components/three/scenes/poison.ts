import * as THREE from "three";
import { SIGOP_LIMIT, SIGOP_MAX, T, isRejected } from "@/lib/attacks/poison";
import { ink, type Ink, type Kit, type Scene3D } from "../kit";
import { clamp01, inOut, mix, outBack, outCubic, pulse, rand, seg, smooth } from "../math";

const SEGMENTS = 20; // pieces of the transaction
const SHEETS = 80; // one per 250 checks
const LENGTH = 6.4;
const TICKS = 40;
const TX_X = -3.1;
const STACK_Z = -1.5;
const NODE_X = 2.7;

const MACHINES = [
  { name: "High-end server", y: 5.3, finish: T.race + 2 },
  { name: "Home desktop", y: 3.15, finish: T.end * 2.1 },
  { name: "Small home node", y: 1, finish: T.end * 9 },
];

/**
 * A transaction lies on the bench. Every signature check sends a beam across
 * all of it and leaves a sheet on the pile: the pile is the work.
 */
export function buildPoison(kit: Kit): Scene3D {
  const pieces = kit.boxes(SEGMENTS, { glow: 0.3 });
  const sheets = kit.boxes(SHEETS, { sharp: true, glow: 0.35 });
  const shards = kit.boxes(70, { glow: 0.6 });
  const ticks = kit.boxes(TICKS * 3, { glow: 0.9 });
  const chain = kit.boxes(10, { glow: 0.4 });
  const gauge = kit.boxes(2, { sharp: true, glow: 0.8 });

  const block = kit.mesh(kit.unitBox, kit.metal("steel", 0.05));
  const honest = kit.mesh(kit.unitBox, kit.metal("mint", 0.35));
  const beam = kit.mesh(kit.sharpBox, kit.light("amber", 3, 0.85), false);
  const limit = kit.mesh(kit.sharpBox, kit.light("mint", 1.8, 0.9), false);

  // Bench the transaction rests on.
  const bench = kit.mesh(kit.unitBox, kit.metal("coal"));
  bench.position.set(TX_X, 0.1, 0.3);
  bench.scale.set(LENGTH + 1, 0.2, 1.7);

  // Three machines on a rack.
  MACHINES.forEach((machine, i) => {
    const body = kit.mesh(kit.unitBox, kit.metal("slate", 0.03));
    if (i === 0) body.scale.set(1.3, 0.95, 0.9);
    if (i === 1) body.scale.set(1.2, 0.78, 0.16);
    if (i === 2) body.scale.set(0.78, 0.16, 0.56);
    body.position.set(NODE_X, machine.y, 0);
    const shelf = kit.mesh(kit.unitBox, kit.metal("coal"));
    shelf.scale.set(4.3, 0.08, 1.3);
    shelf.position.set(NODE_X + 1, machine.y - 0.62, 0);
    if (i === 0) {
      for (let u = 0; u < 3; u++) {
        const slot = kit.mesh(kit.sharpBox, kit.metal("coal"), false);
        slot.scale.set(1.1, 0.18, 0.02);
        slot.position.set(NODE_X, machine.y + 0.28 - u * 0.28, 0.46);
      }
    }
    if (i === 1) {
      const screen = kit.mesh(kit.sharpBox, kit.light("steel", 0.35), false);
      screen.scale.set(1.06, 0.62, 0.02);
      screen.position.set(NODE_X, machine.y, 0.09);
      const foot = kit.mesh(kit.unitBox, kit.metal("slate"));
      foot.scale.set(0.16, 0.3, 0.16);
      foot.position.set(NODE_X, machine.y - 0.45, 0);
    }
    if (i === 2) {
      for (let chip = 0; chip < 3; chip++) {
        const part = kit.mesh(kit.unitBox, kit.metal(chip === 0 ? "steel" : "coal"));
        part.scale.set(0.2, 0.1, 0.2);
        part.position.set(NODE_X - 0.24 + chip * 0.24, machine.y + 0.12, chip === 1 ? -0.12 : 0.08);
      }
    }
  });
  const post = kit.mesh(kit.unitBox, kit.metal("coal"));
  post.scale.set(0.14, 6, 0.14);
  post.position.set(NODE_X + 3, 3, -0.5);
  const post2 = kit.mesh(kit.unitBox, kit.metal("coal"));
  post2.scale.set(0.14, 6, 0.14);
  post2.position.set(NODE_X - 1, 3, -0.5);

  const txLabel = kit.label({ px: 13 });
  const stackLabel = kit.label({ px: 14, anchor: [0.5, 0] });
  const limitLabel = kit.label({ px: 13, anchor: [0, 0.5] });
  const nodeLabels = MACHINES.map(() => kit.label({ px: 12, anchor: [0.5, 0] }));
  const attackerLabel = kit.label({ px: 12, anchor: [0, 0.1] });
  const othersLabel = kit.label({ px: 12, anchor: [0, 0.9] });

  const amber = ink("amber");
  const red = ink("red");
  const mint = ink("mint");
  const steel = ink("steel", 0.8);
  const dim = ink("slate", 0.35);
  const c = new THREE.Color();

  return {
    shots: [
      { t: 0, at: [-0.9, 2.9, 0.3], yaw: -0.3, pitch: 0.2, w: 12.4, h: 8.3 },
      { t: T.check, at: [-2.9, 1.4, 0], yaw: -0.16, pitch: 0.34, w: 9.5, h: 5.2 },
      { t: T.storm, at: [-0.6, 3.1, 0], yaw: -0.26, pitch: 0.18, w: 12.8, h: 8.5 },
      { t: T.stall, at: [0.6, 3.2, 0], yaw: 0.22, pitch: 0.12, w: 11.4, h: 8.3 },
      { t: T.race, at: [-0.9, 2.7, 1], yaw: 0.04, pitch: 0.28, w: 14.6, h: 9.8 },
    ],
    pose(t, bip54, sigops, clock) {
      const over = sigops > SIGOP_LIMIT;
      const rejected = isRejected(bip54, sigops);
      const load = sigops / SIGOP_MAX;
      const broken = rejected ? T.check + 3.6 : Infinity;
      const gone = t > broken;

      // Block slides in and opens into the transaction.
      const arrive = outCubic(seg(t, 0.4, 2.8));
      const open = inOut(seg(t, 3.2, T.open + 0.8));
      block.visible = open < 1;
      block.position.set(mix(-13, TX_X, arrive), 1.3, 0.3);
      block.scale.setScalar(1.9 * (1 - open));
      block.rotation.set(0, mix(-1.2, 0.35, arrive) + open * 1.5, 0);

      const count = smooth(seg(t, T.check, T.check + 3.2));
      for (let i = 0; i < SEGMENTS; i++) {
        const k = outBack(seg(t, 3.5 + i * 0.07, 4.6 + i * 0.07));
        if (k <= 0 || gone) {
          pieces.hide(i);
          continue;
        }
        const w = LENGTH / SEGMENTS;
        const counted = bip54 && count > i / SEGMENTS;
        c.copy(over ? red : amber).lerp(steel, i % 2 ? 0.35 : 0);
        if (counted) c.multiplyScalar(1.5);
        const shake = rejected ? pulse(t, T.check + 3, broken) * 0.05 : 0;
        pieces.set(
          i,
          TX_X - LENGTH / 2 + (i + 0.5) * w + Math.sin(clock * 50 + i) * shake,
          0.2 + 0.35 * k,
          0.3,
          w * 0.9,
          0.7 * k,
          1.15,
          c,
        );
      }
      pieces.commit();
      txLabel.set(
        gone ? "" : `One transaction\n${sigops.toLocaleString("en-US")} signature checks`,
        over ? "red" : "amber",
        TX_X,
        0.25,
        1.75,
        seg(t, T.open, T.open + 0.8) * (1 - seg(t, T.race, T.race + 1)),
      );

      // Shatter on rejection.
      const blast = t - broken;
      for (let i = 0; i < shards.count; i++) {
        if (!gone || blast > 3.2) {
          shards.hide(i);
          continue;
        }
        const a = rand(i) * Math.PI * 2;
        const speed = 1.2 + rand(i + 50) * 3;
        const y = 0.6 + (2 + rand(i + 9) * 4) * blast - 4.9 * blast * blast * 0.8;
        const s = (0.1 + rand(i + 4) * 0.24) * (1 - blast / 3.2);
        shards.set(
          i,
          TX_X + (rand(i + 20) - 0.5) * LENGTH + Math.cos(a) * speed * blast * 0.6,
          Math.max(s / 2, y),
          0.3 + Math.sin(a) * speed * blast,
          s,
          s,
          s,
          red,
          blast * 5 * rand(i),
          blast * 4,
          0,
        );
      }
      shards.commit();

      // The counter and its limit (BIP54 only).
      const gaugeOn = bip54 ? smooth(seg(t, T.check - 0.8, T.check)) * (1 - seg(t, T.storm - 0.6, T.storm + 0.4)) : 0;
      const limitX = TX_X - LENGTH / 2 + LENGTH * 0.62;
      if (gaugeOn > 0) {
        const reach = over ? Math.min(1, count * 1.15) * 0.72 : (sigops / SIGOP_LIMIT) * 0.62 * count;
        const gw = Math.max(0.02, LENGTH * reach);
        gauge.set(0, TX_X, 1.75, 0.3, LENGTH * gaugeOn, 0.1, 0.1, dim);
        gauge.set(1, TX_X - LENGTH / 2 + gw / 2, 1.75, 0.34, gw, 0.16, 0.14, reach > 0.62 ? red : mint);
      } else {
        gauge.hide(0);
        gauge.hide(1);
      }
      gauge.commit();
      limit.visible = gaugeOn > 0;
      limit.position.set(limitX, 1.75, 0.34);
      limit.scale.set(0.05, 0.9 * gaugeOn, 0.5);
      limitLabel.set(
        rejected && count > 0.9 ? "Over 2,500: invalid" : "Limit: 2,500 checks",
        rejected && count > 0.9 ? "red" : "mint",
        limitX + 0.2,
        2.35,
        0.34,
        gaugeOn,
      );

      // Beam passes: three slow ones, then a blur.
      const works = !rejected;
      const sweepStart = bip54 ? T.check + 3.4 : T.check;
      const slow = (t - sweepStart) / 1.7;
      const fast = t > sweepStart + 5.1;
      const sweeping = works && t > sweepStart && t < T.race + 2;
      beam.visible = sweeping;
      if (sweeping) {
        const phase = fast ? (clock * 2.4 + t) % 1 : slow % 1;
        beam.position.set(TX_X - LENGTH / 2 + LENGTH * phase, 0.85, 0.3);
        beam.scale.set(fast ? 0.5 : 0.07, 1.7, 1.5);
        (beam.material as THREE.MeshBasicMaterial).opacity = fast ? 0.35 : 0.85;
      }

      const total = Math.max(1, Math.round(SHEETS * load));
      const shown = works
        ? t < sweepStart + 5.1
          ? Math.min(total, Math.max(0, slow))
          : Math.min(total, 3 + (total - 3) * Math.pow(seg(t, sweepStart + 5.1, T.stall), 1.5))
        : 0;
      const sheetH = 0.062;
      for (let i = 0; i < SHEETS; i++) {
        const k = clamp01(shown - i);
        if (k <= 0) {
          sheets.hide(i);
          continue;
        }
        const e = outCubic(k);
        c.copy(amber).lerp(red, Math.min(1, i / 34)).multiplyScalar(i % 2 ? 0.72 : 1);
        sheets.set(
          i,
          TX_X + (rand(i) - 0.5) * 0.08,
          mix(0.9, 0.05 + i * sheetH, e),
          mix(0.3, STACK_Z, e),
          LENGTH * (0.985 + rand(i + 3) * 0.015),
          sheetH * 0.72,
          1.3,
          c,
        );
      }
      sheets.commit();
      const pileChecks = Math.round((shown / total) * sigops);
      stackLabel.set(
        works && t > sweepStart + 1.6
          ? `${((Math.round(pileChecks / 250) * 250) / 1000).toFixed(1)} GB hashed`
          : "",
        pileChecks > SIGOP_LIMIT ? "red" : "amber",
        TX_X,
        0.3 + shown * sheetH,
        STACK_Z,
        seg(t, sweepStart + 1.6, sweepStart + 2.2),
      );

      // Machines and their progress rings.
      const begin = bip54 ? T.check + 4.4 : T.check + 0.6;
      MACHINES.forEach((machine, m) => {
        const span = (machine.finish - T.check) * Math.max(0.03, load);
        const progress = rejected ? seg(t, begin, begin + 0.8) : seg(t, begin, begin + span);
        const done = progress >= 1;
        const cx = NODE_X + 1.9;
        for (let i = 0; i < TICKS; i++) {
          const a = Math.PI / 2 - (i / TICKS) * Math.PI * 2;
          const lit = progress > i / TICKS;
          c.copy(lit ? (done ? mint : over ? red : amber) : dim);
          if (!done && lit) c.multiplyScalar(1.25);
          ticks.set(m * TICKS + i, cx + Math.cos(a) * 0.48, machine.y + Math.sin(a) * 0.48, 0.1, 0.1, 0.035, 0.05, c, 0, 0, a);
        }
        const pct = Math.floor(progress * 100);
        const state = t < begin ? "" : done ? ": in sync" : `: ${pct}%`;
        nodeLabels[m]!.set(
          // One line: two would reach the machine on the shelf above.
          `${machine.name}${state}`,
          done ? "mint" : t < begin ? "steel" : over ? "red" : "amber",
          NODE_X + 0.9,
          machine.y + 0.56,
          0.4,
          smooth(seg(t, 1.5, 2.5)),
        );
      });
      ticks.commit();

      // Next honest block replaces the rejected one.
      const next = rejected ? outCubic(seg(t, T.storm + 0.6, T.storm + 2.6)) : 0;
      honest.visible = next > 0;
      honest.position.set(mix(-13, TX_X, next), 1.15, 0.3);
      honest.scale.setScalar(1.5);
      honest.rotation.y = mix(-1.4, 0.35, next) + clock * 0.15;

      // The race for the next blocks.
      const fair = rejected || !over;
      const race = smooth(seg(t, T.race, T.race + 0.8));
      for (let i = 0; i < 10; i++) {
        const row = i < 5 ? 0 : 1;
        const col = i % 5;
        const allowed = row === 0 ? (fair ? (col < 4 ? 1 : 0) : 1) : fair ? (col < 4 ? 1 : 0) : col < 1 ? 1 : 0;
        const k = allowed * outBack(seg(t, T.race + col * 1.15, T.race + col * 1.15 + 0.6));
        if (k <= 0) {
          chain.hide(i);
          continue;
        }
        const s = 0.72 * k;
        c.copy(fair ? (bip54 ? mint : amber) : row === 0 ? red : steel);
        chain.set(i, -4.6 + col * 1.15, s / 2, 2.9 + row * 1.25, s, s, s, c);
      }
      chain.commit();
      const attackerInk: Ink = fair ? "steel" : "red";
      attackerLabel.set("Attacker's blocks", attackerInk, 0.75, 0.4, 2.9, race);
      othersLabel.set("Everyone else", fair ? "mint" : "steel", 0.75, 0.4, 4.15, race);
    },
  };
}
