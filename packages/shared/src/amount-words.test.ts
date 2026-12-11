import { describe, expect, it } from 'vitest';
import { amountInWords } from './amount-words';

describe('amountInWords', () => {
  it.each([
    [0, 'zéro'],
    [1, 'un'],
    [21, 'vingt et un'],
    [71, 'soixante et onze'],
    [80, 'quatre-vingts'],
    [81, 'quatre-vingt-un'],
    [99, 'quatre-vingt-dix-neuf'],
    [100, 'cent'],
    [200, 'deux cents'],
    [250, 'deux cent cinquante'],
    [1000, 'mille'],
    [80_000, 'quatre-vingt mille'],
    [200_000, 'deux cent mille'],
    [300_000, 'trois cent mille'],
    [500_000, 'cinq cent mille'],
    [1_325_000, 'un million trois cent vingt-cinq mille'],
    [2_000_000, 'deux millions'],
    [575_080, 'cinq cent soixante-quinze mille quatre-vingts'],
    [1_000_000_000, 'un milliard'],
  ])('%i → %s', (n, words) => {
    expect(amountInWords(n)).toBe(words);
  });
});
