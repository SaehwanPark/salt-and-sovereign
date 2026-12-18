import {
  buildSaveSummary,
  err,
  ok,
  parseSaveJson,
  serializeSave,
} from '../core/index.ts';
import type { GameState, Result, SaveEnvelope, SaveSummary, StaticGameData } from '../core/index.ts';

export type SaveSlotId = 'auto' | 'slot1' | 'slot2' | 'slot3';

const SLOT_KEYS: Readonly<Record<SaveSlotId, string>> = {
  auto: 'salt_and_sovereign_auto_v1',
  slot1: 'salt_and_sovereign_slot1_v1',
  slot2: 'salt_and_sovereign_slot2_v1',
  slot3: 'salt_and_sovereign_slot3_v1',
};

export const SLOT_LABELS: Readonly<Record<SaveSlotId, string>> = {
  auto: '자동 저장 (입항 시)',
  slot1: '항해 일지 1',
  slot2: '항해 일지 2',
  slot3: '항해 일지 3',
};

export function saveToSlot(slotId: SaveSlotId, state: GameState): Result<string, string> {
  try {
    const json = serializeSave(state, new Date().toISOString());
    window.localStorage.setItem(SLOT_KEYS[slotId], json);
    return ok(json);
  } catch (e) {
    const message = e instanceof Error ? e.message : '알 수 없는 저장 오류';
    return err(`브라우저 저장에 실패했습니다: ${message}`);
  }
}

export function loadFromSlot(
  slotId: SaveSlotId,
  data: StaticGameData,
): Result<SaveEnvelope, string> {
  try {
    const raw = window.localStorage.getItem(SLOT_KEYS[slotId]);
    if (!raw) return err('저장된 데이터가 없습니다.');
    return parseSaveJson(raw, data);
  } catch (e) {
    const message = e instanceof Error ? e.message : '알 수 없는 불러오기 오류';
    return err(`저장 데이터를 읽지 못했습니다: ${message}`);
  }
}

export function deleteSlot(slotId: SaveSlotId): void {
  try {
    window.localStorage.removeItem(SLOT_KEYS[slotId]);
  } catch {
    // Ignore storage denial during cleanup.
  }
}

export interface SlotStatus {
  readonly slotId: SaveSlotId;
  readonly summary: SaveSummary | null;
  readonly error: string | null;
}

export function listSlotStatuses(data: StaticGameData): readonly SlotStatus[] {
  const ids: readonly SaveSlotId[] = ['auto', 'slot1', 'slot2', 'slot3'];
  return ids.map((slotId) => {
    const raw = (() => {
      try {
        return window.localStorage.getItem(SLOT_KEYS[slotId]);
      } catch {
        return null;
      }
    })();
    if (!raw) {
      return { slotId, summary: null, error: null };
    }
    const parsed = parseSaveJson(raw, data);
    if (!parsed.ok) {
      return { slotId, summary: null, error: parsed.error };
    }
    return {
      slotId,
      summary: buildSaveSummary(parsed.value, data, SLOT_LABELS[slotId]),
      error: null,
    };
  });
}

export function hasAnyValidSave(data: StaticGameData): boolean {
  const statuses = listSlotStatuses(data);
  return statuses.some((s) => s.summary !== null);
}

export function getMostRecentSlotId(data: StaticGameData): SaveSlotId | null {
  let bestSlot: SaveSlotId | null = null;
  let bestTime = -Infinity;
  for (const s of listSlotStatuses(data)) {
    if (!s.summary) continue;
    const t = Date.parse(s.summary.savedAtIso);
    if (Number.isFinite(t) && t > bestTime) {
      bestTime = t;
      bestSlot = s.slotId;
    }
  }
  return bestSlot;
}

export function triggerJsonExport(state: GameState): void {
  const json = serializeSave(state, new Date().toISOString());
  const blob = new Blob([json], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `salt-and-sovereign-day${state.day}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
