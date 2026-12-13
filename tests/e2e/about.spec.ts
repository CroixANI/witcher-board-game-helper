// Дата сборки на «О проекте»: статическая подпись «Сайт обновлён:» с `<time datetime="YYYY-MM-DD">`,
// видна без JavaScript. Ожидаемый текст выводится из `datetime` в UTC — без сверки с часами.
import { expect, test } from '@playwright/test';

const LABEL = 'Сайт обновлён:';

const russianDate = new Intl.DateTimeFormat('ru-RU', {
  day: 'numeric',
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
});

test.describe('дата сборки без JavaScript', () => {
  test.use({ javaScriptEnabled: false });

  test('«О проекте»: подпись с <time> и датой по-русски', async ({ page }) => {
    await page.goto('about/');

    const line = page.locator('main p', { hasText: LABEL });
    await expect(line).toBeVisible();
    const time = line.locator('time');
    await expect(time).toBeVisible();

    const datetime = (await time.getAttribute('datetime')) ?? '';
    expect(datetime).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const date = new Date(`${datetime}T00:00:00Z`);
    expect(Number.isNaN(date.getTime()), `datetime «${datetime}» — валидная дата`).toBe(false);
    expect(date.toISOString().slice(0, 10), 'datetime — существующая дата').toBe(datetime);

    const formatted = russianDate.format(date);
    await expect(time).toHaveText(formatted);
    await expect(time).toHaveText(/^\d{1,2}\s[а-я]+\s\d{4}(\sг\.)?$/);
    await expect(line).toHaveText(`${LABEL} ${formatted}`);
  });

  test('на главной подписи нет', async ({ page }) => {
    await page.goto('');
    await expect(page.locator('main')).toBeVisible();
    await expect(page.getByText(LABEL)).toHaveCount(0);
  });
});
