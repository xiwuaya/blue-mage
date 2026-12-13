export interface QuestCopySource {
  name: string;
  npc?: string;
  map: string;
  position?: number[];
}

/** 单行任务文案：任务名、NPC、接取地点、坐标。 */
export function formatQuestCopy(source: QuestCopySource): string {
  const position = source.position;
  if (!position || position.length < 2) return "";
  const [x, y] = position;
  return `任务：${source.name}｜NPC：${source.npc || "资料待补充"}｜接取地点：${source.map} (X:${x}, Y:${y})`;
}

export interface TotemCopySource {
  item: string;
  npc: string;
  map: string;
  position?: number[];
}

/** 单行图腾兑换文案：物品、NPC、地点、坐标。 */
export function formatTotemCopy(source: TotemCopySource): string {
  const position = source.position;
  if (!position || position.length < 2) return "";
  const [x, y] = position;
  return `图腾兑换：${source.item}｜NPC：${source.npc}｜地点：${source.map} (X:${x}, Y:${y})`;
}

/** 写剪贴板；优先 Clipboard API，失败时回退到 textarea + execCommand。 */
export async function copyToClipboard(text: string): Promise<boolean> {
  if (!text) return false;

  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    /* 回退到 execCommand */
  }

  const textArea = document.createElement("textarea");
  textArea.value = text;
  textArea.style.position = "fixed";
  textArea.style.left = "-9999px";
  textArea.style.opacity = "0";
  document.body.appendChild(textArea);
  try {
    textArea.focus();
    textArea.select();
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    textArea.remove();
  }
}
