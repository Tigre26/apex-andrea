import { expect, it } from 'vitest';
import { matches, searchText } from '../search';
import type { Activity } from '../types';

// 12 maggio 2022, ore 9 italiane (UTC+2)
const act = { name: 'Giro della Maddalena e Città', startTime: Date.UTC(2022, 4, 12, 7) / 1000, tzOffset: 7200 } as Activity;
const t = searchText(act);

it('trova per titolo, senza badare a maiuscole e accenti', () => {
  expect(matches('maddalena', t)).toBe(true);
  expect(matches('citta', t)).toBe(true);
  expect(matches('giro maddalena', t)).toBe(true);
  expect(matches('stelvio', t)).toBe(false);
});

it('trova per data scritta in vari modi', () => {
  for (const q of ['12/05/2022', '12/5/2022', '12/05/22', '12/05', '12-05-2022', '2022-05-12', 'maggio 2022', '12 maggio', 'maggio', '2022'])
    expect(matches(q, t), q).toBe(true);
  expect(matches('13/05/2022', t)).toBe(false);
  expect(matches('giugno 2022', t)).toBe(false);
});

it('unisce titolo e data', () => {
  expect(matches('maddalena 2022', t)).toBe(true);
  expect(matches('maddalena 2021', t)).toBe(false);
});
