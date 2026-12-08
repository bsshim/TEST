'use client';

import { equity, unrealizedPnl } from '@/engine';
import { START_CASH, useSimStore } from '@/store/simulator';
import { fmtKrw, fmtQty, fmtSigned, fmtTime, toneClass } from './format';

/** 총자산, 손익, 보유 포지션, 미체결 주문, 체결 내역을 보여줍니다. */
export function AccountPanel() {
  const candles = useSimStore((s) => s.candles);
  const idx = useSimStore((s) => s.idx);
  const account = useSimStore((s) => s.account);
  const cancelPending = useSimStore((s) => s.cancelPending);

  const price = candles[idx].c;
  const total = equity(account, price);
  const unreal = unrealizedPnl(account, price);
  const ret = ((total - START_CASH) / START_CASH) * 100;
  const pct = account.qty > 0 ? ((price - account.avg) / account.avg) * 100 : 0;

  const stats = [
    { label: '총자산', value: `${fmtKrw(total)} KRW`, tone: '' },
    { label: '현금', value: fmtKrw(account.cash), tone: '' },
    { label: '실현 손익', value: fmtSigned(account.realized), tone: toneClass(account.realized) },
    { label: '미실현 손익', value: fmtSigned(unreal), tone: toneClass(unreal) },
    { label: '수익률', value: `${fmtSigned(ret, 2)}%`, tone: toneClass(ret) },
    { label: '누적 수수료', value: fmtKrw(account.fees), tone: '' },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {stats.map((s) => (
          <div key={s.label}>
            <div className="text-xs text-muted">{s.label}</div>
            <div className={`text-base font-semibold tabular-nums ${s.tone}`}>{s.value}</div>
          </div>
        ))}
      </div>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted">보유 포지션</h3>
        {account.qty > 0 ? (
          <table className="w-full text-sm tabular-nums">
            <tbody>
              <Row label="수량" value={`${fmtQty(account.qty)} BTC`} />
              <Row label="평균 매수가" value={fmtKrw(account.avg)} />
              <Row label="평가 금액" value={fmtKrw(account.qty * price)} />
              <Row
                label="미실현 손익"
                value={`${fmtSigned(unreal)} (${fmtSigned(pct, 2)}%)`}
                tone={toneClass(unreal)}
              />
            </tbody>
          </table>
        ) : (
          <p className="text-sm text-muted">보유 중인 코인이 없습니다.</p>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted">미체결 지정가 주문</h3>
        {account.pending.length === 0 ? (
          <p className="text-sm text-muted">대기 중인 주문이 없습니다.</p>
        ) : (
          <table className="w-full text-sm tabular-nums">
            <thead className="text-muted">
              <tr>
                <th className="text-left font-medium">구분</th>
                <th className="text-right font-medium">지정가</th>
                <th className="text-right font-medium">수량</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {account.pending.map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className={`py-1.5 font-semibold ${o.side === 'BUY' ? 'text-up' : 'text-down'}`}>
                    {o.side === 'BUY' ? '매수' : '매도'}
                  </td>
                  <td className="text-right">{fmtKrw(o.price)}</td>
                  <td className="text-right">{fmtQty(o.qty)}</td>
                  <td className="text-right">
                    <button className="rounded border border-line px-2 text-xs text-muted hover:text-text" onClick={() => cancelPending(o.id)}>
                      취소
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h3 className="mb-2 text-sm font-semibold text-muted">체결 내역</h3>
        {account.fills.length === 0 ? (
          <p className="text-sm text-muted">체결 내역이 없습니다.</p>
        ) : (
          <div className="max-h-64 overflow-auto">
            <table className="w-full min-w-[460px] text-sm tabular-nums">
              <thead className="sticky top-0 bg-panel text-muted">
                <tr>
                  <th className="text-left font-medium">시각</th>
                  <th className="text-left font-medium">구분</th>
                  <th className="text-left font-medium">유형</th>
                  <th className="text-right font-medium">가격</th>
                  <th className="text-right font-medium">수량</th>
                  <th className="text-right font-medium">수수료</th>
                </tr>
              </thead>
              <tbody>
                {[...account.fills].reverse().map((f, i) => (
                  <tr key={`${f.idx}-${i}`} className="border-t border-line">
                    <td className="py-1.5">{fmtTime(candles[f.idx].t)}</td>
                    <td className={`font-semibold ${f.side === 'BUY' ? 'text-up' : 'text-down'}`}>
                      {f.side === 'BUY' ? '매수' : '매도'}
                    </td>
                    <td>{KIND_TEXT[f.kind]}</td>
                    <td className="text-right">{fmtKrw(f.price)}</td>
                    <td className="text-right">{fmtQty(f.qty)}</td>
                    <td className="text-right">{fmtKrw(f.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

const KIND_TEXT = {
  MARKET: '시장가',
  LIMIT: '지정가',
  STOP: '손절',
  TAKE: '익절',
} as const;

function Row({ label, value, tone = '' }: { label: string; value: string; tone?: string }) {
  return (
    <tr className="border-t border-line first:border-t-0">
      <th className="py-1.5 text-left font-medium text-muted">{label}</th>
      <td className={`py-1.5 text-right ${tone}`}>{value}</td>
    </tr>
  );
}
