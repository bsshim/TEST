import { beforeEach, describe, expect, it } from 'vitest';
import { equity } from '../src/engine';
import { INITIAL_IDX, START_CASH, useSimStore, visibleCandles } from '../src/store/simulator';

const get = () => useSimStore.getState();

beforeEach(() => {
  get().reset();
});

describe('리플레이 시계', () => {
  it('시작 시점에는 현재 봉까지만 보이고 미래 봉은 노출되지 않는다', () => {
    const visible = visibleCandles(get());
    expect(get().idx).toBe(INITIAL_IDX);
    expect(visible).toHaveLength(INITIAL_IDX + 1);
    expect(visible.at(-1)).toBe(get().candles[INITIAL_IDX]);
  });

  it('step은 봉을 한 칸 진행하고 자산 곡선 이력을 한 칸 늘린다', () => {
    get().step();
    expect(get().idx).toBe(INITIAL_IDX + 1);
    expect(get().equityHistory).toHaveLength(INITIAL_IDX + 2);
  });

  it('마지막 봉에 도달하면 재생을 멈춘다', () => {
    useSimStore.setState({ idx: get().candles.length - 1, playing: true });
    get().step();
    expect(get().playing).toBe(false);
    expect(get().idx).toBe(get().candles.length - 1);
  });

  it('속도는 1x, 2x, 4x, 8x 순서로 바뀌고 한 바퀴 돌면 1x로 돌아간다', () => {
    const indices = [];
    for (let i = 0; i < 5; i++) {
      get().cycleSpeed();
      indices.push(get().speedIndex);
    }
    expect(indices).toEqual([1, 2, 3, 0, 1]);
  });
});

describe('주문 연결', () => {
  it('시장가 매수 후 포지션이 생기고 자산 곡선의 현재 값이 갱신된다', () => {
    get().submitMarket('BUY', 0.05);
    expect(get().account.qty).toBeCloseTo(0.05, 6);
    expect(get().notice?.tone).toBe('ok');
    const price = get().candles[INITIAL_IDX].c;
    expect(get().equityHistory[INITIAL_IDX]).toBeCloseTo(equity(get().account, price), 6);
  });

  it('현금이 부족한 주문은 상태를 바꾸지 않고 오류를 알린다', () => {
    get().submitMarket('BUY', 1_000_000);
    expect(get().account.qty).toBe(0);
    expect(get().account.cash).toBe(START_CASH);
    expect(get().notice).toEqual({ text: '현금이 부족합니다.', tone: 'error' });
  });

  it('지정가 주문은 다음 봉에서 조건이 맞으면 체결된다', () => {
    const next = get().candles[INITIAL_IDX + 1];
    get().submitLimit('BUY', next.l, 0.01);
    expect(get().account.pending).toHaveLength(1);

    get().step();
    expect(get().account.pending).toHaveLength(0);
    expect(get().account.qty).toBeCloseTo(0.01, 6);
  });

  it('포지션이 없을 때 보호 주문 설정은 거부된다', () => {
    get().protect(50_000_000, null);
    expect(get().notice).toEqual({ text: '보유 포지션이 없습니다.', tone: 'error' });
  });

  it('대기 주문을 취소할 수 있다', () => {
    get().submitLimit('BUY', 1, 0.01);
    const id = get().account.pending[0].id;
    get().cancelPending(id);
    expect(get().account.pending).toHaveLength(0);
  });
});
