import { describe, expect, it } from 'vitest';
import {
  renderTemplate,
  smsText,
  templateVariables,
  toE164,
  unknownVariables,
} from './message-template';

describe('modèles de messages', () => {
  it('remplace les variables, y compris avec des espaces', () => {
    expect(
      renderTemplate('Bonjour {{prenom}}, payé {{ montant }} FCFA, solde {{solde}}.', {
        prenom: 'Awa',
        montant: '200 000',
        solde: 300000,
      }),
    ).toBe('Bonjour Awa, payé 200 000 FCFA, solde 300000.');
  });

  it('remplace une variable inconnue ou vide par une chaîne vide', () => {
    expect(renderTemplate('A{{inconnue}}B{{vide}}C', { vide: null })).toBe('ABC');
  });

  it('n’interprète rien d’autre que des variables simples', () => {
    expect(renderTemplate('{{#if x}}{{x.y}}{{ X }}', { x: '1' })).toBe('{{#if x}}{{x.y}}{{ X }}');
  });

  it('liste les variables et repère les inconnues', () => {
    expect(templateVariables('{{a}} {{b}} {{a}}')).toEqual(['a', 'b']);
    expect(unknownVariables('{{prenom}} {{solde}} {{iban}}', ['prenom', 'solde'])).toEqual([
      'iban',
    ]);
  });

  it('met un SMS sur une ligne et le coupe', () => {
    expect(smsText('Bonjour\n\n  Awa ')).toBe('Bonjour Awa');
    expect(smsText('x'.repeat(20), 10)).toBe(`${'x'.repeat(7)}...`);
    expect(smsText('150\u202f000 FCFA, l’échéance « A »')).toBe('150 000 FCFA, l\'échéance "A"');
  });

  it('normalise les numéros', () => {
    expect(toE164('77 123 45 67')).toBe('+221771234567');
    expect(toE164('+221 77-123-45-67')).toBe('+221771234567');
    expect(toE164('00221771234567')).toBe('+221771234567');
    expect(toE164('221771234567')).toBe('+221771234567');
    expect(toE164('12')).toBeNull();
    expect(toE164('abc')).toBeNull();
    expect(toE164(null)).toBeNull();
  });
});
