import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  HELP_SECTIONS,
  helpChunks,
  helpSectionFor,
  helpText,
  searchHelp,
  visibleHelp,
} from './help';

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

  it('découpe le guide en réponses courtes', () => {
    const chunks = helpChunks(HELP_SECTIONS);
    expect(new Set(chunks.map((c) => c.key)).size).toBe(chunks.length);
    expect(chunks.every((c) => c.blocks.length > 0)).toBe(true);
    expect(chunks.map((c) => c.title)).toContain('Je ne reçois pas le code de connexion.');
  });

  it('l’assistant trouve la réponse à une question écrite librement', () => {
    const all = helpChunks(HELP_SECTIONS);
    const first = (q: string) => searchHelp(q, all)[0]?.title;
    expect(first('je ne reçois pas le code')).toBe('Je ne reçois pas le code de connexion.');
    expect(first('Comment refaire une attestation avec la nouvelle signature ?')).toBe(
      'Je veux refaire une attestation avec la nouvelle signature.',
    );
    expect(first('rattrapage plafonné')).toBe('Validation de l’UE et rattrapage');
    expect(first('ajouter le signataire')).toBe(
      'Ajouter le signataire des relevés et attestations',
    );
    expect(searchHelp('météo de demain', all)).toEqual([]);
    expect(searchHelp('comment', all)).toEqual([]);
    // Les rubriques non permises ne sont jamais proposées.
    const limited = searchHelp('importer une promotion', helpChunks(visibleHelp([])));
    expect(limited.some((c) => c.section.id === 'import')).toBe(false);
    expect(searchHelp('importer une promotion', all)[0]?.section.id).toBe('import');
  });
});
