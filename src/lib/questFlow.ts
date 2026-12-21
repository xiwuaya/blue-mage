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

export type QuestFlowRole =
  | "副本解锁任务"
  | "主线进度要求"
  | "备选前置"
  | "支线任务开端"
  | "支线任务"
  | "从这里开始";

export interface QuestFlowParent {
  id: number;
  name: string;
  /** 在当前流程内且该步骤有地图目标 */
  selectable: boolean;
}

export interface QuestFlowStep {
  id: number;
  name: string;
  npc?: string;
  map?: string;
  position?: number[];
  role: QuestFlowRole;
  join?: string;
  parents: QuestFlowParent[];
  /** undefined 表示接取资料缺失，卡片置灰 */
  target?: MethodMapTarget;
}

/** 地图弹窗的统一载荷：卡片数据随 method 一起传递，静态页无需额外接线。 */
export interface QuestMapTarget extends MethodMapTarget {
  dutyName?: string;
  steps?: QuestFlowStep[];
  /** 仅由 questStep 深链指定；缺省时由 MapModal 选中最后一张可选卡片 */
  selectedStepId?: number;
}

export const quests: Record<number, QuestStep> = data.nodes;
const flows: Record<number, number[]> = data.flows;
const unlocks: Record<string, QuestStart> = duties;

/** 与 questMap 保持同一套「途径自己的接取记录优先」的规则。 */
function questStart(method: SpellMethod): QuestStart | undefined {
  return method.questStart ?? ("name" in method ? unlocks[method.name.trim()] : undefined);
}

export function questFlow(method: SpellMethod) {
  if (!("name" in method)) return;
  const duty = questStart(method);
  if (duty?.questId && !duty.mainScenario) return flows[duty.questId];
}

export function stepMap(id: number): MethodMapTarget | undefined {
  const step = quests[id];
  if (step?.map && step.position) {
    return { label: [step.name, step.npc].filter(Boolean).join(" · "),
      map: step.map, mapKey: step.mapKey, positions: [step.position] };
  }
}

/**
 * 打开流程时默认展示的步骤：优先「支线任务开端」，否则退回最后一个可选步骤。
 * 弹窗初始选中项与地图图标悬停预览共用这条规则。
 */
export function defaultQuestStep(steps: QuestFlowStep[]): QuestFlowStep | undefined {
  const start = steps.find(step => step.role === "支线任务开端" && !!step.target);
  if (start) return start;
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i].target) return steps[i];
  }
  return undefined;
}

/**
 * 把解锁流程整理为卡片视图模型。角色判定与
 * tools/pagegen/spell-page-template.js 的 questFlowDetails 保持一致。
 */
export function questFlowSteps(method: SpellMethod): QuestFlowStep[] {
  const ids = questFlow(method);
  if (!ids || !ids.length) return [];

  const lastId = ids[ids.length - 1];
  const start = questStart(method);
  // 末步（副本解锁任务）以接取记录为准，避免节点数据缺少子区域后缀时
  // 与 MapButton 的悬浮预览显示不一致。
  const useStart = !!start && start.questId === lastId;

  // 「备选前置」：某个 join === "any" 步骤的任一前置。
  const alternatives: number[] = [];
  ids.forEach(id => {
    const step = quests[id];
    if (step?.join === "any") {
      step.parents.forEach(parent => {
        if (alternatives.indexOf(parent) < 0) alternatives.push(parent);
      });
    }
  });

  // 第一张真正的支线任务：与卡片栏蓝色边框的目标一致。
  const firstSideId = ids.find(id => {
    const step = quests[id];
    return id !== lastId && !!step && !step.main
      && alternatives.indexOf(id) < 0 && step.parents.length > 0;
  });

  const steps: QuestFlowStep[] = [];
  ids.forEach(id => {
    const step = quests[id];
    if (!step) return;

    const isLast = id === lastId;
    const fromStart = useStart && isLast ? start : undefined;
    const npc = fromStart ? fromStart.npc : step.npc;
    const map = fromStart ? fromStart.map : step.map;
    const position = fromStart ? fromStart.position : step.position;
    const mapKey = fromStart ? fromStart.mapKey : step.mapKey;

    const role: QuestFlowRole = isLast ? "副本解锁任务"
      : step.main ? "主线进度要求"
      : alternatives.indexOf(id) >= 0 ? "备选前置"
      : id === firstSideId ? "支线任务开端"
      : step.parents.length ? "支线任务" : "从这里开始";

    steps.push({
      id,
      name: step.name,
      npc,
      map,
      position,
      role,
      join: step.join,
      parents: step.parents.map(parentId => {
        const parent = quests[parentId];
        return {
          id: parentId,
          name: parent ? parent.name : String(parentId),
          selectable: ids.indexOf(parentId) >= 0 && !!stepMap(parentId)
        };
      }),
      target: map && position
        ? {
            label: [step.name, npc].filter(Boolean).join(" · "),
            map,
            mapKey,
            positions: [position]
          }
        : undefined
    });
  });

  return steps;
}
