import { SPEEDS, useSimStore, type SimState } from '@/store/simulator';
import { loadSnapshotRaw, saveSnapshot } from './db';
import { SNAPSHOT_VERSION, validateSnapshot, type Snapshot } from './snapshot';

const SAVE_DELAY_MS = 300;

export function toSnapshot(s: SimState): Snapshot {
  return {
    version: SNAPSHOT_VERSION,
    idx: s.idx,
    account: s.account,
    equityHistory: s.equityHistory,
    speedIndex: s.speedIndex,
    strategyId: s.strategyId,
    strategyParams: s.strategyParams,
    savedAt: Date.now(),
  };
}

/** 저장 대상 필드가 하나라도 바뀌었는지. 재생 여부·안내 문구·백테스트는 저장하지 않습니다. */
const changed = (a: SimState, b: SimState) =>
  a.idx !== b.idx ||
  a.account !== b.account ||
  a.speedIndex !== b.speedIndex ||
  a.strategyId !== b.strategyId ||
  a.strategyParams !== b.strategyParams;

/**
 * 저장된 세션을 불러와 스토어에 반영한 뒤, 이후 변경을 자동 저장합니다.
 * 반환값은 정리 함수입니다. 정리 시 아직 저장 안 된 변경은 바로 저장합니다.
 */
export function startPersistence(): () => void {
  let cancelled = false;
  let unsubscribe: (() => void) | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let dirty = false;

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    if (!dirty) return;
    dirty = false;
    void saveSnapshot(toSnapshot(useSimStore.getState()));
  };
  const onHide = () => {
    if (document.visibilityState === 'hidden') flush();
  };

  void (async () => {
    const state = useSimStore.getState();
    const snap = validateSnapshot(await loadSnapshotRaw(), state.candles.length, SPEEDS.length);
    if (cancelled) return;
    if (snap) useSimStore.getState().hydrate(snap);

    unsubscribe = useSimStore.subscribe((next, prev) => {
      if (!changed(next, prev)) return;
      dirty = true;
      if (timer) clearTimeout(timer);
      timer = setTimeout(flush, SAVE_DELAY_MS);
    });
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', flush);
  })();

  return () => {
    cancelled = true;
    unsubscribe?.();
    document.removeEventListener('visibilitychange', onHide);
    window.removeEventListener('pagehide', flush);
    flush();
  };
}
