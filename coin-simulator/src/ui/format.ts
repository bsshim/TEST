export const fmtKrw = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const fmtQty = (n: number) => n.toFixed(4);
export const fmtSigned = (n: number, digits = 0) =>
  (n >= 0 ? '+' : '') + (digits ? n.toFixed(digits) : fmtKrw(n));
export const fmtTime = (t: number) => {
  const d = new Date(t);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${pad(d.getUTCMonth() + 1)}/${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:00`;
};
/** 상승은 빨강, 하락은 파랑 (국내 거래소 관례). */
export const toneClass = (n: number) => (n >= 0 ? 'text-up' : 'text-down');

/** 차트 가격 축 표기: 천 단위 구분 기호, 소수점 없음. */
export const krwAxisFormat = {
  type: 'custom' as const,
  formatter: (price: number) => Math.round(price).toLocaleString('ko-KR'),
  minMove: 1,
};
