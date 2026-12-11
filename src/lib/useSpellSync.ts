import { ref, watch, computed } from 'vue';
import spells from "../../tools/data/spells.json";
import { loadSetting, saveSetting } from "./setting";
import {
  ensureAlwaysLearned,
  isAlwaysLearnedIndex,
  isAlwaysLearnedNo,
} from "./spell";
import type { SpellStatusArray, SpellStatus } from "./interface";

const partyData = ref<string[]>(loadSetting<string[]>("party-data") || Array(3).fill(""));
const partyNames = ref<string[]>(loadSetting<string[]>("party-names") || Array(3).fill(""));
const DEFAULT_PARTY_COLORS = [
  "#e6194B", "#3cb44b", "#ffe119", "#4363d8", "#f58231", "#911eb4",
  "#42d4f4", "#f032e6", "#bfef45", "#fabed4", "#469990", "#dcbeff",
  "#9A6324", "#fffac8", "#800000", "#aaffc3", "#808000", "#ffd8b1",
  "#000075", "#a9a9a9"
];

const getDefaultPartyColor = (index: number) =>
  DEFAULT_PARTY_COLORS[index % DEFAULT_PARTY_COLORS.length];

const normalizePartyColors = (colors: string[] | undefined, length: number) => {
  const result = Array.from({ length }, (_, index) =>
    colors?.[index] || getDefaultPartyColor(index)
  );
  return result;
};

const partyColors = ref<string[]>(normalizePartyColors(
  loadSetting<string[]>("party-colors"),
  (loadSetting<string[]>("party-data") || Array(3).fill("")).length + 1
));
const partyVisibilityStates = ref<number[]>(loadSetting<number[]>("party-visibility-states") || Array(3).fill(0));

const user1Name = ref<string>(loadSetting<string>("user1-name") || "");
const user1VisibilityState = ref<number>(loadSetting<number>("user1-visibility-state") ?? 0);
const user1Spells = ref<string>("");

// null 表示多人视图，0 表示单独查看用户1。
const savedFocus = loadSetting<number | null>("focused-user-slot");
const focusedSlot = ref<number | null>(
  typeof savedFocus === "number" && Number.isInteger(savedFocus) &&
  savedFocus >= 0 && savedFocus <= partyData.value.length ? savedFocus : null
);
const mainUserSlot = computed(() => focusedSlot.value ?? 0);
// 空文本表示未配置的队友，保留非空标记才能继续编辑已全部掌握的队友。
export const fullyLearned = "已全部掌握";
const formatSlotText = (slot: number, text: string) => slot > 0 && !text ? fullyLearned : text;

// 解析「未掌握技能编号串」。锁定技能永远已掌握，任何来源的文本都不能把它算作未掌握。
const parseUnlearnedNos = (text: string) =>
  new Set(
    (text.match(/\d+/g) || [])
      .map(Number)
      .filter((no) => !isAlwaysLearnedNo(no))
  );

// 去掉「未掌握技能编号串」里的锁定技能编号，并规范化成升序、空格分隔
const normalizeUnlearnedString = (text: string) =>
  Array.from(parseUnlearnedNos(text))
    .sort((a, b) => a - b)
    .join(" ");

// 由当前存档生成「未掌握技能编号串」（各槽位文本框的统一数据形态）
const buildUnlearnedString = (status: SpellStatusArray) =>
  spells
    .filter((_, i) => status[i] !== 1)
    .map((s: any) => Number(s.no))
    .sort((a: number, b: number) => a - b)
    .join(" ");

// 由编号串重建存档（文本框编辑 -> 主页勾选 的解析，原用户 1 监听的泛化）
const rebuildStatusFromString = (val: string): SpellStatusArray => {
  const unlearnedSet = parseUnlearnedNos(val);
  // 锁定技能强制为已掌握，即便文本里出现了它的编号
  return spells.map((s: any, i: number) =>
    isAlwaysLearnedIndex(i) || !unlearnedSet.has(Number(s.no)) ? 1 : 0
  );
};

// 指针所指槽位的文本（槽 0 = 用户 1 文本框，槽 k = 队友文本框），可写。
// 左侧法书和个人视图从同一份文本派生进度。
const mainUserSpells = computed<string>({
  get: () => {
    if (mainUserSlot.value === 0) return user1Spells.value;
    return partyData.value[mainUserSlot.value - 1] ?? "";
  },
  set: (val) => {
    if (mainUserSlot.value === 0) {
      user1Spells.value = val;
      return;
    }
    const idx = mainUserSlot.value - 1;
    if (idx >= partyData.value.length || partyData.value[idx] === val) return;
    const newPartyData = [...partyData.value];
    newPartyData[idx] = val;
    partyData.value = newPartyData;
  },
});

const spellStatus = computed(() => rebuildStatusFromString(mainUserSpells.value));

// 主用户名（主页横幅用）
const mainUserName = computed(() =>
  mainUserSlot.value === 0
    ? (user1Name.value || "用户1")
    : (partyNames.value[mainUserSlot.value - 1] || `用户${mainUserSlot.value + 1}`)
);

// 槽位显示名：所指槽位带「(我)」后缀（未掌握名单徽标用）
const slotDisplayName = (slot: number) => {
  const base =
    slot === 0
      ? user1Name.value || "用户 1"
      : partyNames.value[slot - 1] || `用户 ${slot + 1}`;
  return slot === mainUserSlot.value ? `${base} (我)` : base;
};

// 标记是否已经初始化过监听器
let isInitialized = false;

export function useSpellSync() {
  if (!isInitialized) {
    // --- 首次加载初始化 ---

    // 旧版切到队友时 spell-status 属于该队友，用户1的原始进度在 user1-spells。
    const savedUser1 = loadSetting<string>("user1-spells");
    const legacyStatus = loadSetting<SpellStatusArray>("spell-status");
    user1Spells.value = savedUser1 ?? buildUnlearnedString(ensureAlwaysLearned(legacyStatus ?? []));
    // 旧版在用户1视角以 spell-status 为准。
    if (savedFocus === undefined && !loadSetting<number>("main-user-slot") && legacyStatus) {
      user1Spells.value = buildUnlearnedString(ensureAlwaysLearned(legacyStatus));
    }
    watch(user1Spells, text => {
      saveSetting("user1-spells", text);
      saveSetting("spell-status", rebuildStatusFromString(text));
    }, { immediate: true });
    watch(focusedSlot, slot => saveSetting("focused-user-slot", slot), { immediate: true });
    watch(mainUserSpells, val => {
      const normalized = val.trim() ? formatSlotText(mainUserSlot.value, normalizeUnlearnedString(val)) : "";
      if (normalized !== val) mainUserSpells.value = normalized;
    });
    watch(user1Name, val => saveSetting("user1-name", val));
    watch(user1VisibilityState, val => saveSetting("user1-visibility-state", val));
    watch(partyData, val => saveSetting("party-data", val), { deep: true });
    watch(partyNames, val => saveSetting("party-names", val), { deep: true });
    watch(partyColors, val => saveSetting("party-colors", val), { deep: true });
    watch(partyVisibilityStates, val => saveSetting("party-visibility-states", val), { deep: true });
    isInitialized = true; // 上锁，确保后续任何组件再次调用也不会重复挂载监听器
  }

  // --- 衍生状态计算 (Computed) ---
  
  // 解析有效的队伍用户（计算未掌握人数时，直接跳过被隐藏的用户）
  const validUsers = computed(() => {
    const users = [];
    if (user1VisibilityState.value !== 2) {
      users.push(parseUnlearnedNos(user1Spells.value));
    }
    for (let i = 0; i < partyData.value.length; i++) {
      if (partyVisibilityStates.value[i] !== 2) {
        const str = partyData.value[i] || "";
        if (str.trim()) {
          users.push(parseUnlearnedNos(str));
        }
      }
    }
    return users;
  });

  // 计算出每个技能有多少个有效且未隐藏的用户尚未掌握
  const unlearnedCountMap = computed(() => {
    const map = new Map<number, number>();
    spells.forEach((spell: any) => {
      let count = 0;
      validUsers.value.forEach(userSet => {
        if (userSet.has(Number(spell.no))) count++;
      });
      map.set(Number(spell.no), count);
    });
    return map;
  });

  // 新增：附带用户名称的有效用户数据（主用户带「(我)」后缀）
  const validUsersWithNames = computed(() => {
    const users: { name: string, color: string, set: Set<number> }[] = [];
    if (user1VisibilityState.value !== 2) {
      users.push({ name: slotDisplayName(0), color: partyColors.value[0] || getDefaultPartyColor(0), set: parseUnlearnedNos(user1Spells.value) });
    }
    for (let i = 0; i < partyData.value.length; i++) {
      if (partyVisibilityStates.value[i] !== 2) {
        const str = partyData.value[i] || "";
        if (str.trim()) {
          users.push({ name: slotDisplayName(i + 1), color: partyColors.value[i + 1] || getDefaultPartyColor(i + 1), set: parseUnlearnedNos(str) });
        }
      }
    }
    return users;
  });

  // 新增：计算出每个技能究竟被哪些人未掌握
  const unlearnedNamesMap = computed(() => {
    const map = new Map<number, string[]>();
    spells.forEach((spell: any) => {
      const names: string[] = [];
      validUsersWithNames.value.forEach(user => {
        if (user.set.has(Number(spell.no))) names.push(user.name);
      });
      map.set(Number(spell.no), names);
    });
    return map;
  });

  const unlearnedUsersMap = computed(() => {
    const map = new Map<number, { name: string, color: string }[]>();
    spells.forEach((spell: any) => {
      const users: { name: string, color: string }[] = [];
      validUsersWithNames.value.forEach(user => {
        if (user.set.has(Number(spell.no))) users.push({ name: user.name, color: user.color });
      });
      map.set(Number(spell.no), users);
    });
    return map;
  });

  // 是否处于多人模式（至少有一个未隐藏且非空的队友存在时，主界面才启用多人视图）
  const isPartyModeActive = computed(() => {
    if (focusedSlot.value !== null) return false;
    return user1VisibilityState.value === 2 ||
      partyData.value.some((str, i) => str.trim() && partyVisibilityStates.value[i] !== 2);
  });

  // --- 核心操作方法 (Actions) ---
  const applySpellChanges = (indices: number[], learned: boolean) => {
    const updateText = (slot: number, text: string) => {
      const missing = parseUnlearnedNos(text);
      for (const index of indices) {
        const no = Number(spells[index].no);
        if (learned) missing.delete(no);
        else missing.add(no);
      }
      return formatSlotText(slot, Array.from(missing).sort((a, b) => a - b).join(" "));
    };
    if (focusedSlot.value !== null) {
      mainUserSpells.value = updateText(focusedSlot.value, mainUserSpells.value);
      return;
    }
    if (user1VisibilityState.value !== 2) user1Spells.value = updateText(0, user1Spells.value);
    partyData.value = partyData.value.map((text, i) =>
      text.trim() && partyVisibilityStates.value[i] !== 2 ? updateText(i + 1, text) : text
    );
  };

  const handleStatusChange = (index: number, learned: SpellStatus | boolean) => {
    if (spells[index] && !isAlwaysLearnedIndex(index)) applySpellChanges([index], !!learned);
  };

  const handleBatchStatusChange = (patch: string, learned: boolean) => {
    const indices: number[] = [];
    spells.forEach((spell, i) => {
      if (!isAlwaysLearnedIndex(i) && (patch === "all" || spell.patch === patch)) indices.push(i);
    });
    applySpellChanges(indices, learned);
  };

  // 返回所有给 UI 渲染或调用的变量与方法
  return {
    spellStatus,
    partyData,
    partyNames,
    partyColors,
    partyVisibilityStates,
    user1Name,
    user1VisibilityState,
    user1Spells,
    mainUserSlot,
    mainUserName,
    focusedSlot,
    unlearnedCountMap,
    unlearnedNamesMap,
    unlearnedUsersMap,
    isPartyModeActive,
    handleStatusChange,
    handleBatchStatusChange
  };
}
