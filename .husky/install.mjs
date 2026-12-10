// Installe les hooks Git en développement seulement (ignoré en CI, en image Docker ou si husky est absent).
if (process.env.CI || process.env.NODE_ENV === 'production') process.exit(0);
try {
  const husky = (await import('husky')).default;
  console.log(husky());
} catch {
  // husky non installé (installation filtrée) : rien à faire.
}
