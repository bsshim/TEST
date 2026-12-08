'use client';

import { useState } from 'react';
import { FEE_RATE, type Side } from '@/engine';
import { useSimStore } from '@/store/simulator';
import { fmtKrw } from './format';

type OrderType = 'MARKET' | 'LIMIT';

const toneClass = { ok: 'text-ok', warn: 'text-warn', error: 'text-up' } as const;

export function OrderPanel() {
  const [side, setSide] = useState<Side>('BUY');
  const [type, setType] = useState<OrderType>('MARKET');
  const [qty, setQty] = useState('0.05');
  const [limitPrice, setLimitPrice] = useState('');
  const [stop, setStop] = useState('');
  const [take, setTake] = useState('');

  const candles = useSimStore((s) => s.candles);
  const idx = useSimStore((s) => s.idx);
  const cash = useSimStore((s) => s.account.cash);
  const holdingQty = useSimStore((s) => s.account.qty);
  const notice = useSimStore((s) => s.notice);
  const submitMarket = useSimStore((s) => s.submitMarket);
  const submitLimit = useSimStore((s) => s.submitLimit);
  const protect = useSimStore((s) => s.protect);

  const current = candles[idx].c;
  const price = type === 'LIMIT' ? Number(limitPrice) || 0 : current;
  const qtyNum = Number(qty) || 0;
  const notional = qtyNum * price;
  const fee = notional * FEE_RATE;

  const applyPercent = (p: number) => {
    const q =
      side === 'BUY' ? (cash * p) / (price * (1 + FEE_RATE)) : holdingQty * p;
    setQty((Math.floor(q * 1e4) / 1e4).toFixed(4));
  };

  const onPlace = () => {
    if (type === 'MARKET') submitMarket(side, qtyNum);
    else submitLimit(side, Number(limitPrice), qtyNum);
  };

  const onProtect = () =>
    protect(stop ? Number(stop) : null, take ? Number(take) : null);

  const inputClass =
    'rounded-md border border-line bg-bg px-2 py-1.5 text-right tabular-nums outline-none focus:border-accent';

  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 gap-1.5">
        <button
          className={`rounded-md py-2 font-bold ${side === 'BUY' ? 'bg-up text-white' : 'border border-line text-muted'}`}
          onClick={() => setSide('BUY')}
        >
          매수
        </button>
        <button
          className={`rounded-md py-2 font-bold ${side === 'SELL' ? 'bg-down text-white' : 'border border-line text-muted'}`}
          onClick={() => setSide('SELL')}
        >
          매도
        </button>
      </div>

      <label className="flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
        주문 유형
        <select
          className="w-36 rounded-md border border-line bg-bg px-2 py-1.5 text-text"
          value={type}
          onChange={(e) => setType(e.target.value as OrderType)}
        >
          <option value="MARKET">시장가</option>
          <option value="LIMIT">지정가</option>
        </select>
      </label>

      {type === 'LIMIT' && (
        <label className="flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
          지정가 (KRW)
          <input
            className={`${inputClass} w-36`}
            type="number"
            step={1000}
            value={limitPrice}
            placeholder={fmtKrw(current)}
            onChange={(e) => setLimitPrice(e.target.value)}
          />
        </label>
      )}

      <label className="flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
        수량 (BTC)
        <input
          className={`${inputClass} w-36`}
          type="number"
          step="0.0001"
          min="0"
          value={qty}
          onChange={(e) => setQty(e.target.value)}
        />
      </label>

      <div className="grid grid-cols-4 gap-1">
        {[0.25, 0.5, 0.75, 1].map((p) => (
          <button
            key={p}
            className="rounded border border-line bg-bg py-1 text-xs text-muted hover:text-text"
            onClick={() => applyPercent(p)}
          >
            {p * 100}%
          </button>
        ))}
      </div>

      <div className="rounded-md bg-bg p-2 text-xs text-muted">
        주문 금액 <b className="text-text">{fmtKrw(notional)}</b> KRW · 예상 수수료 {fmtKrw(fee)}
      </div>

      <button
        className={`rounded-md py-2.5 font-bold text-white ${side === 'BUY' ? 'bg-up' : 'bg-down'}`}
        onClick={onPlace}
      >
        {side === 'BUY' ? '매수' : '매도'} {type === 'LIMIT' ? '지정가 주문' : '주문'}
      </button>

      <div className="mt-2 border-t border-line pt-3">
        <h4 className="mb-2 text-sm font-semibold text-muted">손절·익절 (보유 포지션)</h4>
        <label className="mb-2 flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
          손절가 (KRW)
          <input className={`${inputClass} w-36`} type="number" step={1000} value={stop} onChange={(e) => setStop(e.target.value)} />
        </label>
        <label className="mb-2 flex items-center justify-between gap-2 whitespace-nowrap text-sm text-muted">
          익절가 (KRW)
          <input className={`${inputClass} w-36`} type="number" step={1000} value={take} onChange={(e) => setTake(e.target.value)} />
        </label>
        <button className="w-full rounded-md border border-line py-2 text-sm hover:bg-line" onClick={onProtect}>
          보유 포지션에 적용
        </button>
      </div>

      {notice && <div className={`min-h-5 text-sm ${toneClass[notice.tone]}`}>{notice.text}</div>}
    </div>
  );
}
