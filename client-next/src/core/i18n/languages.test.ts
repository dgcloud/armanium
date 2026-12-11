import { describe, expect, it } from 'vitest';
import { matchLanguage } from './languages';

describe('matchLanguage', () => {
  const all = ['en', 'sv', 'pt-BR'] as const;

  it('takes the same tag, in any case', () => {
    expect(matchLanguage(['pt-BR'], [...all])).toBe('pt-BR');
    expect(matchLanguage(['PT-br'], [...all])).toBe('pt-BR');
    expect(matchLanguage(['SV'], [...all])).toBe('sv');
  });

  it('else the first offered language with the same primary subtag', () => {
    expect(matchLanguage(['pt'], [...all])).toBe('pt-BR');
    expect(matchLanguage(['pt-PT'], [...all])).toBe('pt-BR');
    expect(matchLanguage(['en-GB'], [...all])).toBe('en');
    expect(matchLanguage(['sv-SE'], [...all])).toBe('sv');
  });

  it('follows the order of the preferences, each one before the next is tried', () => {
    expect(matchLanguage(['de-DE', 'sv-SE', 'en'], [...all])).toBe('sv');
    expect(matchLanguage(['pt-PT', 'en'], [...all])).toBe('pt-BR');
    expect(matchLanguage(['en-US', 'sv'], [...all])).toBe('en');
  });

  it('only considers the offered languages', () => {
    expect(matchLanguage(['sv-SE', 'en'], ['en', 'pt-BR'])).toBe('en');
  });

  it('is null when nothing fits or nothing is preferred', () => {
    expect(matchLanguage(['de-DE', 'fr'], [...all])).toBeNull();
    expect(matchLanguage([], [...all])).toBeNull();
    expect(matchLanguage(['sv'], [])).toBeNull();
  });
});
