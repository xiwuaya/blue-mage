import { encounterMap, questMap, spells } from "./spell";
import type { MethodMapTarget } from "./spell";
import { questFlowSteps } from "./questFlow";
import type { QuestMapTarget } from "./questFlow";
import { totemMap } from "./totem";

export function resolveMapLink(
  params: URLSearchParams
): { spellName: string; method: QuestMapTarget } | undefined {
  const spell = spells.find(entry => String(entry.action) === params.get("action"));
  const index = params.get("method");
  const selected = index && /^\d+$/.test(index) ? spell?.method[Number(index)] : undefined;
  if (!spell || !selected) return;

  const steps = questFlowSteps(selected);
  const base = questMap(selected);
  const dutyName = "name" in selected ? selected.name.trim() : undefined;

  const rawStep = Number(params.get("questStep"));
  const step = params.get("questStep") !== null && Number.isInteger(rawStep)
    ? steps.find(entry => entry.id === rawStep && !!entry.target)
    : undefined;

  if (step) {
    const method: MethodMapTarget | undefined = base ?? step.target;
    if (!method) return;
    return {
      spellName: spell.spell,
      method: { ...method, dutyName, steps, selectedStepId: step.id }
    };
  }

  const map = params.get("map");
  if (map === "quest") {
    if (!base) return;
    return {
      spellName: spell.spell,
      method: steps.length ? { ...base, dutyName, steps } : base
    };
  }

  if (map === "encounter") {
    const target = encounterMap(selected);
    if (!target) return;
    return { spellName: spell.spell, method: target };
  }

  if (map === "totem") {
    const target = totemMap(selected);
    if (!target) return;
    return { spellName: spell.spell, method: target };
  }
}
