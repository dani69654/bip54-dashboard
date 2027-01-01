"use client";

import { useSearchParams } from "next/navigation";
import { AttackTheater } from "@/components/AttackTheater";
import { isAttackId } from "@/lib/attacks";

export function SimulatorClient() {
  const scenario = useSearchParams().get("scenario");
  return (
    <AttackTheater
      initial={isAttackId(scenario) ? scenario : "timewarp"}
      syncUrl
    />
  );
}
