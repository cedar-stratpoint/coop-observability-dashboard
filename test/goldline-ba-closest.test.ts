import {describe, expect, it} from 'vitest';
import {closestBas} from '../src/goldline-ba';

const roster = ['Carmie M. Caridad', 'Alexiana Balase', 'Leonisa Ramos', 'Marilyn Dumampo', 'Rhea Mae Bermil', 'Ma. Sofia C. Lucero'];

describe('closestBas', () => {
  it('puts the recorded spelling first for a misread first name', () => {
    expect(closestBas('Cirra M. Caridad', roster)[0]).toBe('Carmie M. Caridad');
  });
  it('catches a surname slip', () => {
    expect(closestBas('Marilyn Dumampao', roster)[0]).toBe('Marilyn Dumampo');
    expect(closestBas('Rhea Mae Bernil', roster)[0]).toBe('Rhea Mae Bermil');
  });
  it('ignores case, dots, middle initials and Ma.', () => {
    expect(closestBas('sofia lucerro', roster)[0]).toBe('Ma. Sofia C. Lucero');
  });
  it('helps while typing', () => {
    expect(closestBas('Leonisa Ram', roster)[0]).toBe('Leonisa Ramos');
  });
  it('does not suggest the same name back, or unrelated names', () => {
    expect(closestBas('Carmie Caridad', roster)).not.toContain('Carmie M. Caridad');
    expect(closestBas('Juana Dela Cruz', roster)).toEqual([]);
    expect(closestBas('Jo', roster)).toEqual([]);
  });
  it('only returns roster names, at most the limit', () => {
    const out = closestBas('Leonisa Ramas', ['Leonisa Ramos', 'LEONISA RAMOR', 'Leonisa Ramos'], {limit: 2});
    expect(out.length).toBeLessThanOrEqual(2);
    for (const n of out) expect(['Leonisa Ramos', 'LEONISA RAMOR']).toContain(n);
  });
  it('never crosses to an unrelated first name (Vanessa is not Marilyn)', () => {
    const r = ['Marilyn Dumampo', 'Vanessa Diumampo'];
    expect(closestBas('Vanessa Diomampo', r)).toEqual(['Vanessa Diumampo']);
    expect(closestBas('Vanessa Diumampo', ['Marilyn Dumampo'])).toEqual([]);
  });
  it('ranks a same-first-name match above a misread first name', () => {
    expect(closestBas('Carmie Caridat', ['Carmie M. Caridad', 'Cirra Caridad'])[0]).toBe('Carmie M. Caridad');
  });
});
