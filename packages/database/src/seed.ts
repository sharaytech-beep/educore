/**
 * Seed de DÉVELOPPEMENT uniquement (CLAUDE.md §5.3) : jamais exécuté en production.
 * Le module 01 y ajoute le Super Admin (variables SUPER_ADMIN_*) et deux établissements de démonstration.
 */
async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Le seed de développement est interdit en production.');
  }
  console.warn(
    'Seed : aucune donnée à créer pour l’instant (le schéma est vide jusqu’au module 01).',
  );
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
