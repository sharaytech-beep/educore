import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { HELP_SECTIONS, helpSectionFor, helpText, visibleHelp } from './help';

describe('centre d’aide', () => {
  it('ouvre la rubrique de l’écran, la plus précise d’abord', () => {
    expect(helpSectionFor('/')?.id).toBe('reperes');
    expect(helpSectionFor('/releves')?.id).toBe('documents');
    expect(helpSectionFor('/deliberations/abc')?.id).toBe('notes');
    expect(helpSectionFor('/deliberations/import')?.id).toBe('import');
    expect(helpSectionFor('/documents/modeles')?.id).toBe('etablissement');
    expect(helpSectionFor('/documents')?.id).toBe('documents');
    expect(helpSectionFor('/notesxyz')).toBeUndefined();
    expect(helpSectionFor('/aide')).toBeUndefined();
  });

  it('ne propose que les rubriques permises', () => {
    const ids = visibleHelp([]).map((s) => s.id);
    expect(ids).toEqual(['connexion', 'reperes', 'modules', 'faq']);
    expect(visibleHelp(['deliberations.history.import']).map((s) => s.id)).toContain('import');
    // Sans la permission, le bouton « ? » d'un écran réservé renvoie à l'accueil de l'aide.
    expect(helpSectionFor('/deliberations/import', visibleHelp([]))).toBeUndefined();
  });

  it('a des identifiants uniques et des écrans qui existent', () => {
    const ids = HELP_SECTIONS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const app = join(__dirname, '..', 'app', '(app)');
    for (const route of HELP_SECTIONS.flatMap((s) => s.routes)) {
      if (route === '/' || route === '/enseignant') continue; // accueil ; portail enseignant (groupe (portail))
      expect(existsSync(join(app, route)), route).toBe(true);
    }
  });

  it('cherche dans le texte sans les marques de gras', () => {
    const text = helpText(HELP_SECTIONS.find((s) => s.id === 'calcul')!);
    expect(text).toContain('plafonnée à 10');
    expect(text).not.toContain('**');
  });
});
