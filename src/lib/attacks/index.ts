import type { FixId } from "@/lib/bip54";
import { duplicate } from "./duplicate";
import { merkle } from "./merkle";
import { poison } from "./poison";
import { timewarp } from "./timewarp";
import type { AttackModel } from "./types";

export const ATTACKS: Record<FixId, AttackModel> = {
  timewarp,
  poison,
  merkle,
  duplicate,
};

export const ATTACK_IDS: FixId[] = ["timewarp", "poison", "merkle", "duplicate"];

export function isAttackId(value: string | null): value is FixId {
  return value !== null && (ATTACK_IDS as string[]).includes(value);
}
