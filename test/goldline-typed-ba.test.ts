import {describe, expect, it} from 'vitest';
import {typedBaPlan} from '../src/goldline-ba';

// QA Nov 29: a reviewer typed "Vanessa Diomampo" over the roster's misread "Vanessa Diampo"; commit
// swapped it back. A typed name now wins and respells the one look-alike roster BA.
describe('typedBaPlan', () => {
  const roster = ['Vanessa Diampo', 'Elaiza Mae V. Caleon', 'Ma. Sofia Lucero'];
  it('respells the one roster BA who is the same person under another spelling', () => {
    expect(typedBaPlan('Vanessa  Diomampo', roster)).toEqual({kind: 'respell', from: 'Vanessa Diampo', to: 'Vanessa Diomampo'});
  });
  it('the same spelling (case, dots, spaces aside) is not a change', () => {
    expect(typedBaPlan('ma sofia lucero', roster)).toEqual({kind: 'same', name: 'Ma. Sofia Lucero'});
  });
  it('someone new is new; two look-alikes are never guessed between', () => {
    expect(typedBaPlan('Rhea Mae Bermil', roster)).toEqual({kind: 'new', name: 'Rhea Mae Bermil'});
    expect(typedBaPlan('Vanessa Diomampo', ['Vanessa Diampo', 'Vanessa Dimampo'])).toEqual({kind: 'new', name: 'Vanessa Diomampo'});
  });
});
