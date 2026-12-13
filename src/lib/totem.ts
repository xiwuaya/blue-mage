import exchangeData from "../../tools/data/totem-exchange.json";
import { SpellType } from "./spell";
import type { MethodMapTarget, SpellMethod } from "./spell";
import { formatTotemCopy } from "./questCopy";

interface TotemExchange {
  npc: string;
  item?: string;
  map: string;
  mapKey?: number;
  position: number[];
}

const exchange = exchangeData as TotemExchange;

/**
 * 所有图腾兑换途径共用一个兑换地点（异男子嘎希迦）。
 * 复用 MapModal 的 MethodMapTarget，不引入单独的地图组件。
 */
export function totemMap(method: SpellMethod): MethodMapTarget | undefined {
  if (method.type !== SpellType.Totem) return;
  return {
    label: `图腾兑换 · ${exchange.npc}`,
    map: exchange.map,
    mapKey: exchange.mapKey,
    positions: [exchange.position],
    copyText: formatTotemCopy({
      item: exchange.item || "天青图腾",
      npc: exchange.npc,
      map: exchange.map,
      position: exchange.position
    })
  };
}
