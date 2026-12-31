// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { TrackerPanel } from '../../src/islands/TrackerPanel';
import type { Location } from '../../src/lib/content-schemas';

afterEach(cleanup);

const loc = (id: string, name: string, school?: string): Location => ({
  id,
  name,
  terrain: 'forest',
  neighbors: [],
  actions: [],
  ...(school && { school }),
});
const map = [loc('vizima', 'Вызима'), loc('kaer-morhen', 'Каэр Морхен', 'wolf'), loc('ard', 'Ард')];

const select = () =>
  screen.getByRole('combobox', { name: 'Ваш ведьмак в локации' }) as HTMLSelectElement;

describe('<TrackerPanel>', () => {
  it('показывает текущую локацию; в списке все локации карты по алфавиту', () => {
    render(<TrackerPanel map={map} location="kaer-morhen" persistent onChange={() => {}} />);
    expect(select().value).toBe('kaer-morhen');
    expect([...select().options].map((o) => o.textContent)).toEqual([
      'Ард',
      'Вызима',
      'Каэр Морхен',
    ]);
    expect(screen.getByRole('region', { name: 'Локация ведьмака' })).toBeTruthy();
  });

  it('ручной выбор передаёт id локации', () => {
    const onChange = vi.fn();
    render(<TrackerPanel map={map} location="kaer-morhen" persistent onChange={onChange} />);
    fireEvent.change(select(), { target: { value: 'vizima' } });
    expect(onChange).toHaveBeenCalledWith('vizima');
  });

  it('хранилище недоступно: предупреждение, что локация не сохранится', () => {
    render(<TrackerPanel map={map} location="ard" persistent={false} onChange={() => {}} />);
    expect(screen.getByRole('status').textContent).toMatch(
      /Локация не сохранится после перезагрузки/,
    );
  });

  it('с рабочим хранилищем предупреждения нет', () => {
    render(<TrackerPanel map={map} location="ard" persistent onChange={() => {}} />);
    expect(screen.queryByRole('status')).toBeNull();
  });
});
