import { expect, test, type Page } from '@playwright/test';

/** 콘솔 오류와 페이지 예외를 모아 테스트 끝에서 검사합니다. */
function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('pageerror', (e) => errors.push(String(e)));
  return errors;
}

const barText = (page: Page) => page.getByText(/\d+ \/ \d+ 봉/);
const barIndex = async (page: Page) => Number((await barText(page).textContent())!.match(/(\d+) \//)![1]);

test.describe('대시보드', () => {
  test('첫 화면: 시작 시점까지의 봉만 보이고 오류가 없다', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await expect(page.getByText('COIN SIM')).toBeVisible();
    await expect(barText(page)).toHaveText('61 / 300 봉');
    await expect(page.locator('canvas').first()).toBeVisible();
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    expect(overflow).toBe(false);
    expect(errors).toEqual([]);
  });

  test('한 봉 진행과 초기화', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '⏭ 한 봉' }).click();
    await page.getByRole('button', { name: '⏭ 한 봉' }).click();
    await expect(barText(page)).toHaveText('63 / 300 봉');
    await page.getByRole('button', { name: '초기화' }).click();
    await expect(barText(page)).toHaveText('61 / 300 봉');
  });

  test('재생 중에는 봉이 자동으로 늘고 일시정지하면 멈춘다', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: '8x' }).or(page.getByRole('button', { name: '1x' })).click();
    await page.getByRole('button', { name: '▶ 재생' }).click();
    await expect.poll(() => barIndex(page)).toBeGreaterThan(62);
    await page.getByRole('button', { name: '❚❚ 일시정지' }).click();
    const stopped = await barIndex(page);
    await page.waitForTimeout(1200);
    expect(await barIndex(page)).toBe(stopped);
  });

  test('시장가 매수 후 체결 내역이 나타난다', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    const order = page.locator('section', { hasText: '주문' }).first();
    await order.getByRole('spinbutton').first().fill('0.01');
    await order.getByRole('button', { name: '매수 주문' }).click();
    await expect(page.getByText('매수 체결: 0.01 BTC')).toBeVisible();
    expect(errors).toEqual([]);
  });

  test('잔고를 넘는 주문은 거절 안내가 뜬다', async ({ page }) => {
    await page.goto('/');
    const order = page.locator('section', { hasText: '주문' }).first();
    await order.getByRole('spinbutton').first().fill('100');
    await order.getByRole('button', { name: '매수 주문' }).click();
    await expect(page.getByText(/현금|부족/).first()).toBeVisible();
  });
});

test.describe('전략 실행', () => {
  test('백테스트 결과 카드가 표시되고 파라미터를 바꾸면 사라진다', async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto('/');
    await page.getByLabel('전략 선택').selectOption('sma-cross');
    await page.getByRole('button', { name: '전체 구간 백테스트' }).click();
    const result = page.getByTestId('backtest-result');
    await expect(result).toContainText('전략 수익률');
    await expect(result).toContainText('매수 후 보유');
    await expect(result).toContainText('미래 봉 포함');

    // 백테스트는 리플레이 화면(현재 봉)에 영향을 주지 않는다.
    await expect(barText(page)).toHaveText('61 / 300 봉');

    await page.getByLabel('매수 비중 (현금 %)').fill('20');
    await expect(result).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('전략을 켜고 재생하면 자동 매매 안내가 나오고, 초기화하면 전략이 해제된다', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel('전략 선택').selectOption('rsi-reversion');
    // 전략이 신호를 낼 때까지 한 봉씩 진행한다 (남은 239봉 안에 거래가 생긴다).
    const step = page.getByRole('button', { name: '⏭ 한 봉' });
    const signal = page.getByText(/전략 (매수|매도)/);
    let seen = false;
    for (let i = 0; i < 239 && !seen; i++) {
      await step.click();
      seen = (await signal.count()) > 0;
    }
    expect(seen).toBe(true);
    await page.getByRole('button', { name: '초기화' }).click();
    await expect(page.getByLabel('전략 선택')).toHaveValue('');
    await expect(barText(page)).toHaveText('61 / 300 봉');
  });
});
