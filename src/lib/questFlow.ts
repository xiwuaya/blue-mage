import data from "../../tools/data/quest-flows.json";
import duties from "../../tools/data/duty-unlocks.json";
import type { QuestStart, SpellMethod, MethodMapTarget } from "./spell";

interface QuestStep {
  name: string;
  parents: number[];
  main?: boolean;
  join?: string;
  npc?: string;
  map?: string;
  mapKey?: number;
  position?: number[];
}

export const quests: Record<number, QuestStep> = data.nodes;
const flows: Record<number, number[]> = data.flows;
const unlocks: Record<string, QuestStart> = duties;

export function questFlow(method: SpellMethod) {
  if (!("name" in method)) return;
  const duty = method.questStart ?? unlocks[method.name.trim()];
  if (duty?.questId && !duty.mainScenario) return flows[duty.questId];
}

export function stepMap(id: number): MethodMapTarget | undefined {
  const step = quests[id];
  if (step?.map && step.position) {
    return { label: [step.name, step.npc].filter(Boolean).join(" · "),
      map: step.map, mapKey: step.mapKey, positions: [step.position] };
  }
}
