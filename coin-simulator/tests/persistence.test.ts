import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { SPEEDS, START_CASH, useSimStore } from '../src/store/simulator';
import { clearSnapshot, loadSnapshotRaw, saveSnapshot, useDatabase } from '../src/persistence/db';
import { toSnapshot } from '../src/persistence/sync';
import { SNAPSHOT_VERSION, validateSnapshot } from '../src/persistence/snapshot';

const get = () => useSimStore.getState();
const N = () => get().candles.length;
const validate = (raw: unknown) => validateSnapshot(raw, N(), SPEEDS.length);

let dbCount = 0;
beforeEach(() => {
  useDatabase(`test-${dbCount++}`);
  get().reset();
});

/** 매수·진행·전략 설정이 섞인 상태를 만듭니다. */
function play() {
  get().submitMarket('BUY', 0.01);
  get().selectStrategy('sma-cross');
  get().setStrategyParam('fast', 5);
  for (let i = 0; i < 40; i++) get().step();
}

describe('스냅샷 검증', () => {
  it('저장했다가 읽은 값은 그대로 통과한다', async () => {
    play();
    await saveSnapshot(toSnapshot(get()));
    const snap = validate(await loadSnapshotRaw());
    expect(snap).not.toBeNull();
    expect(snap!.idx).toBe(get().idx);
    expect(snap!.account).toEqual(get().account);
    expect(snap!.equityHistory).toEqual(get().equityHistory);
    expect(snap!.strategyId).toBe('sma-cross');
    expect(snap!.strategyParams.fast).toBe(5);
  });

  it('저장본이 없으면 null을 읽는다', async () => {
    expect(await loadSnapshotRaw()).toBeNull();
    expect(validate(null)).toBeNull();
  });

  it('버전·범위·길이·전략 id가 어긋난 값은 버린다', () => {
    const good = toSnapshot(get());
    expect(validate({ ...good, version: SNAPSHOT_VERSION + 1 })).toBeNull();
    expect(validate({ ...good, idx: N() })).toBeNull();
    expect(validate({ ...good, idx: -1 })).toBeNull();
    expect(validate({ ...good, equityHistory: good.equityHistory.slice(1) })).toBeNull();
    expect(validate({ ...good, equityHistory: good.equityHistory.map(() => NaN) })).toBeNull();
    expect(validate({ ...good, speedIndex: SPEEDS.length })).toBeNull();
    expect(validate({ ...good, strategyId: 'nope' })).toBeNull();
    expect(validate({ ...good, account: { ...good.account, cash: 'x' } })).toBeNull();
    expect(validate({ ...good, account: { ...good.account, fills: [{ side: 'HOLD' }] } })).toBeNull();
    expect(validate('garbage')).toBeNull();
  });

  it('전략 파라미터는 허용 범위로 보정한다', () => {
    const good = toSnapshot(get());
    const snap = validate({ ...good, strategyId: 'sma-cross', strategyParams: { fast: 9999, slow: 'x' } });
    expect(snap!.strategyParams.fast).toBeLessThanOrEqual(50);
    expect(Number.isFinite(snap!.strategyParams.slow)).toBe(true);
  });
});

describe('세션 복원', () => {
  it('저장한 상태를 새 스토어 상태로 되살린다', async () => {
    play();
    const before = get();
    await saveSnapshot(toSnapshot(before));
    const { account, idx, equityHistory } = before;

    get().reset();
    expect(get().idx).not.toBe(idx);
    get().hydrate(validate(await loadSnapshotRaw())!);

    const after = get();
    expect(after.idx).toBe(idx);
    expect(after.account).toEqual(account);
    expect(after.equityHistory).toEqual(equityHistory);
    expect(after.strategyId).toBe('sma-cross');
    expect(after.playing).toBe(false);
    expect(after.notice?.tone).toBe('ok');
  });

  it('복원 후 이어서 진행한 결과는 끊김 없이 진행한 결과와 같다', async () => {
    play();
    await saveSnapshot(toSnapshot(get()));
    for (let i = 0; i < 30; i++) get().step();
    const continuous = { fills: get().account.fills, eq: get().equityHistory };

    get().reset();
    get().hydrate(validate(await loadSnapshotRaw())!);
    for (let i = 0; i < 30; i++) get().step();

    expect(get().account.fills).toEqual(continuous.fills);
    expect(get().equityHistory).toEqual(continuous.eq);
  });

  it('저장본 삭제 후에는 읽히지 않는다', async () => {
    await saveSnapshot(toSnapshot(get()));
    await clearSnapshot();
    expect(await loadSnapshotRaw()).toBeNull();
  });

  it('새 세션의 자산 곡선은 시작 자금으로 채워져 있다', () => {
    expect(get().equityHistory.every((v) => v === START_CASH)).toBe(true);
  });
});
