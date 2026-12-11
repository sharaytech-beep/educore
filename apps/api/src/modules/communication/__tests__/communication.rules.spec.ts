import { describe, expect, it } from 'vitest';
import {
  emailHtml,
  retryDelayMs,
  selectChannels,
  type ChannelChoice,
} from '../communication.rules';

const base: ChannelChoice = {
  def: { defaultChannels: ['in_app', 'email', 'sms'], mandatory: false },
  templates: {},
  available: new Set(['email', 'sms'] as const),
  preferences: {},
  contact: { userId: 'u1', email: 'a@b.sn', phone: '+221771234567' },
};

describe('choix des canaux', () => {
  it('suit les canaux par défaut, limités aux canaux disponibles', () => {
    expect(selectChannels(base)).toEqual(['in_app', 'email', 'sms']);
    expect(selectChannels({ ...base, available: new Set(['email'] as const) })).toEqual([
      'in_app',
      'email',
    ]);
  });

  it('un modèle personnalisé active ou coupe un canal', () => {
    expect(
      selectChannels({
        ...base,
        available: new Set(['email', 'sms', 'whatsapp'] as const),
        templates: { email: { active: false }, whatsapp: { active: true } },
      }),
    ).toEqual(['in_app', 'sms', 'whatsapp']);
  });

  it('respecte les préférences, sauf pour un événement obligatoire', () => {
    const prefs = { ...base, preferences: { email: false, in_app: false } };
    expect(selectChannels(prefs)).toEqual(['sms']);
    expect(selectChannels({ ...prefs, def: { ...base.def, mandatory: true } })).toEqual([
      'in_app',
      'email',
      'sms',
    ]);
  });

  it('sans compte : pas de notification interne ; sans adresse : pas de canal', () => {
    expect(
      selectChannels({ ...base, contact: { userId: null, email: 'a@b.sn', phone: null } }),
    ).toEqual(['email']);
  });

  it('annonce : canaux choisis seulement, notification interne forcée', () => {
    expect(
      selectChannels({
        ...base,
        templates: { in_app: { active: false } },
        preferences: { in_app: false },
        restrictTo: ['sms'],
        forceInApp: true,
      }),
    ).toEqual(['in_app', 'sms']);
  });
});

describe('reprises', () => {
  it('attend de plus en plus puis abandonne', () => {
    expect(retryDelayMs(1)).toBe(60_000);
    expect(retryDelayMs(2)).toBe(5 * 60_000);
    expect(retryDelayMs(5)).toBe(180 * 60_000);
    expect(retryDelayMs(6)).toBeNull();
  });
});

describe('e-mail', () => {
  it('échappe le contenu et ajoute logo et bouton', () => {
    const html = emailHtml({
      institutionName: 'IUP <Santé>',
      subject: 'Objet',
      body: 'Ligne 1\nLigne 2\n\n<script>x</script>',
      url: 'https://app/x',
      logoCid: 'logo',
    });
    expect(html).toContain('Ligne 1<br>Ligne 2');
    expect(html).toContain('&#60;script&#62;');
    expect(html).not.toContain('<script>');
    expect(html).toContain('cid:logo');
    expect(html).toContain('https://app/x');
  });
});
