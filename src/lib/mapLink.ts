import { encounterMap, questMap, spells } from "./spell";
import { questFlow, stepMap } from "./questFlow";

export function resolveMapLink(params: URLSearchParams) {
  const spell = spells.find(entry => String(entry.action) === params.get("action"));
  const index = params.get("method");
  const selected = index && /^\d+$/.test(index) ? spell?.method[Number(index)] : undefined;
  if (selected && spell) {
    const step = Number(params.get("questStep"));
    const target = step && questFlow(selected)?.includes(step) ? stepMap(step) :
      params.get("map") === "quest" ? questMap(selected) :
      params.get("map") === "encounter" ? encounterMap(selected) : undefined;
    if (target) return { spellName: spell.spell, method: target };
  }
}
