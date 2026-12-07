/** 한 봉의 시가·고가·저가·종가와 시각(ms). */
export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
}

export type Side = 'BUY' | 'SELL';

/** 체결 원인. MARKET·LIMIT은 주문, STOP·TAKE는 보호 주문(손절·익절)에서 나온 체결입니다. */
export type FillKind = 'MARKET' | 'LIMIT' | 'STOP' | 'TAKE';

export interface Fill {
  idx: number;
  time: number;
  side: Side;
  kind: FillKind;
  price: number;
  qty: number;
  fee: number;
}

export interface PendingOrder {
  id: number;
  side: Side;
  price: number;
  qty: number;
  createdIdx: number;
}

/** 현물 롱 전용 계좌 상태. 엔진 함수는 이 객체를 바꾸지 않고 새 객체를 반환합니다. */
export interface Account {
  cash: number;
  /** 보유 수량 */
  qty: number;
  /** 평균 매수가 (매수 수수료 포함) */
  avg: number;
  /** 누적 실현 손익 (매도 수수료 차감 후) */
  realized: number;
  /** 누적 수수료 */
  fees: number;
  pending: PendingOrder[];
  /** 손절가. 보유 중일 때만 의미가 있습니다. */
  stop: number | null;
  /** 익절가. 보유 중일 때만 의미가 있습니다. */
  take: number | null;
  fills: Fill[];
  nextOrderId: number;
}

export type RejectReason =
  | 'INVALID_QTY'
  | 'INVALID_PRICE'
  | 'INSUFFICIENT_CASH'
  | 'INSUFFICIENT_QTY'
  | 'NO_POSITION'
  | 'INVALID_STOP'
  | 'INVALID_TAKE'
  | 'ORDER_NOT_FOUND';

export type Result<T> = { ok: true; value: T } | { ok: false; reason: RejectReason };
