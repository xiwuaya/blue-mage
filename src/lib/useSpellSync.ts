import { ref, watch, computed } from 'vue';
import spells from "../../tools/data/spells.json";
import { loadSetting, saveSetting } from "./setting";
import {
  ALWAYS_LEARNED_INDEX,
  ensureAlwaysLearned,
  isAlwaysLearnedIndex,
  isAlwaysLearnedNo,
} from "./spell";
import type { SpellStatusArray, SpellStatus } from "./interface";

// 1. 将所有状态定义在函数外部，使其成为全局单例 (类似 Pinia Store)
// const spellStatus = ref<SpellStatusArray>(loadSetting<SpellStatusArray>("spell-status") || []);
const spellStatus = ref<SpellStatusArray>(
  (() => {
    const saved = loadSetting<SpellStatusArray>("spell-status");

    if (saved) {
      // 旧存档可能把 No.1 记成未掌握（旧版允许取消勾选），读取时统一修正并落盘
      const normalized = ensureAlwaysLearned(saved);
      if (normalized !== saved) {
        saveSetting("spell-status", normalized);
      }
      return normalized;
    }

    const defaultStatus = Array(spells.length).fill(0) as SpellStatusArray;
    defaultStatus[ALWAYS_LEARNED_INDEX] = 1;

    saveSetting("spell-status", defaultStatus);

    return defaultStatus;
  })()
);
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

// 主用户指针：0 = 用户 1，k ≥ 1 = 队友 partyData[k-1]。指针所指槽位即「我」，
// 主页勾选状态（spellStatus）记录的就是这个人的存档；其余槽位的文本是静态 blob。
// 「设为我」切换的就是这个指针，数据原地不动（见 AIWorks/主用户切换/plan.md）。
const mainUserSlot = ref<number>(loadSetting<number>("main-user-slot") ?? 0);
const editAllUsers = ref(loadSetting<boolean>("edit-all-users") ?? (mainUserSlot.value === 0));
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
const buildUnlearnedString = () =>
  spells
    .filter((_, i) => spellStatus.value[i] !== 1)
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
// 指针移动会让它整体换源 —— 存档重建监听借这一点统一完成切换后的数据装载。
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

// 主用户名（主页横幅用）
const mainUserName = computed(() =>
  mainUserSlot.value === 0
    ? (user1Name.value || "用户 1")
    : (partyNames.value[mainUserSlot.value - 1] || `用户 ${mainUserSlot.value + 1}`)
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

    // 槽 0 的文本：指针在 0 时从存档派生（历史行为）；指针 ≠ 0 时存档已是
    // 所指队友的数据，槽 0 必须读「user1-spells」里切走时落盘的原「我」数据，
    // 不能从存档重建（否则原「我」的数据会被所指队友覆盖）。无键时（异常态）退回派生。
    user1Spells.value =
      mainUserSlot.value === 0
        ? buildUnlearnedString()
        : normalizeUnlearnedString(
            loadSetting<string>("user1-spells") ?? buildUnlearnedString()
          );
    // 计算结果立即落盘：保存 watcher 注册在其后，捕获不到这次赋值；若不显式写，
    // 「本会话只切换、不打勾」的路径会让该键一直缺失，下次启动指针 ≠ 0 时
    // 无键可读，回退分支会把所指队友的数据错误复制进槽 0
    saveSetting("user1-spells", user1Spells.value);

    // --- 注册响应式监听器 (Watchers) ---
    // 手工编辑文本或切换视角只装载当前存档，全员同步只由主页勾选触发。
    watch(mainUserSpells, (val) => {
      const statusArr = rebuildStatusFromString(val);
      if (JSON.stringify(statusArr) !== JSON.stringify(spellStatus.value)) {
        saveSetting("spell-status", statusArr);
        spellStatus.value = statusArr;
      }
      const normalized = val.trim() ? formatSlotText(mainUserSlot.value, normalizeUnlearnedString(val)) : "";
      if (normalized !== val) mainUserSpells.value = normalized;
    });

    // 4. 自动保存队伍杂项到本地
    watch(user1Name, val => saveSetting("user1-name", val));
    // 槽 0 文本落盘：指针切走后存档（spell-status）归所指队友，刷新页面要靠
    // 这个键还原原「我」的数据
    watch(user1Spells, val => saveSetting("user1-spells", val));
    watch(user1VisibilityState, val => saveSetting("user1-visibility-state", val));
    watch(partyData, val => saveSetting("party-data", val), { deep: true });
    watch(partyNames, val => saveSetting("party-names", val), { deep: true });
    watch(partyColors, val => saveSetting("party-colors", val), { deep: true });
    watch(partyVisibilityStates, val => saveSetting("party-visibility-states", val), { deep: true });
    watch(editAllUsers, val => saveSetting("edit-all-users", val));
    watch(mainUserSlot, val => saveSetting("main-user-slot", val));

    // 5. 指针越界兜底：槽位比指针少（异常态）时回落到用户 1，存档随之从
    //    槽 0 文本重建；正常的删除/重置路径由 PartyModal 显式处理指针跟随
    watch(partyData, () => {
      if (mainUserSlot.value > partyData.value.length) {
        mainUserSlot.value = 0;
        editAllUsers.value = true;
      }
    });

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
    return partyData.value.some((str, i) => str.trim() && partyVisibilityStates.value[i] !== 2);
  });

  // --- 核心操作方法 (Actions) ---
  const setMainUser = (slot: number) => {
    if (slot === mainUserSlot.value || !Number.isInteger(slot) || slot < 0 || slot > partyData.value.length) return;
    const previousText = buildUnlearnedString();
    if (previousText || mainUserSpells.value.trim()) {
      mainUserSpells.value = formatSlotText(mainUserSlot.value, previousText);
    }
    mainUserSlot.value = slot;
    editAllUsers.value = slot === 0;
  };

  const applySpellChanges = (indices: number[], learned: boolean) => {
    const status: SpellStatusArray = spells.map((_, i) => spellStatus.value[i] === 1 ? 1 : 0);
    for (const index of indices) status[index] = learned ? 1 : 0;
    spellStatus.value = status;
    saveSetting("spell-status", status);
    mainUserSpells.value = formatSlotText(mainUserSlot.value, buildUnlearnedString());
    if (!editAllUsers.value) return;

    const updateText = (slot: number, text: string) => {
      const missing = parseUnlearnedNos(text);
      for (const index of indices) {
        const no = Number(spells[index].no);
        if (learned) missing.delete(no);
        else missing.add(no);
      }
      return formatSlotText(slot, Array.from(missing).sort((a, b) => a - b).join(" "));
    };
    if (mainUserSlot.value !== 0) user1Spells.value = updateText(0, user1Spells.value);
    partyData.value = partyData.value.map((text, i) =>
      text.trim() && i + 1 !== mainUserSlot.value ? updateText(i + 1, text) : text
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
    editAllUsers,
    setMainUser,
    unlearnedCountMap,
    unlearnedNamesMap,
    unlearnedUsersMap,
    isPartyModeActive,
    handleStatusChange,
    handleBatchStatusChange
  };
}
