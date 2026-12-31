// Панель текущей локации ведьмака на шагах хода (openspec add-witcher-state, группа 4).
// Локация видна всегда и выбирается вручную из всех локаций карты: она может разойтись со столом.
import { useMemo } from 'preact/hooks';
import type { Location } from '../lib/content-schemas';
import './TrackerPanel.css';

interface Props {
  map: readonly Location[];
  /** id текущей локации. */
  location: string;
  /** `false` — хранилище недоступно, локация забудется при перезагрузке. */
  persistent: boolean;
  onChange: (location: string) => void;
}

export function TrackerPanel({ map, location, persistent, onChange }: Props) {
  const options = useMemo(() => map.toSorted((a, b) => a.name.localeCompare(b.name, 'ru')), [map]);
  return (
    <section class="tracker" aria-label="Локация ведьмака">
      <label class="tracker__field">
        <span class="tracker__label">Ваш ведьмак в локации</span>
        <select
          value={location}
          onChange={(e) => onChange((e.currentTarget as HTMLSelectElement).value)}
        >
          {options.map((l) => (
            <option key={l.id} value={l.id}>
              {l.name}
            </option>
          ))}
        </select>
      </label>
      {!persistent && (
        <p class="tracker__warning" role="status">
          Локация не сохранится после перезагрузки: хранилище браузера недоступно.
        </p>
      )}
    </section>
  );
}
