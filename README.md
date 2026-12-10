# EDUCORE

ERP éducatif SaaS multi-établissements : admissions, scolarité, pédagogie, examens, finances et portails. Le cahier des charges complet est dans [`docs/PRD.md`](docs/PRD.md).

## Démarrer avec Claude Code

### Prérequis
- Node.js 20 ou plus, pnpm (`npm i -g pnpm`), Docker Desktop, Git
- Claude Code (`npm i -g @anthropic-ai/claude-code`)

### Première session
```bash
cd educore
git init && git add . && git commit -m "chore: kit de démarrage EDUCORE"
cp .env.example .env          # puis remplir les secrets
docker compose up -d
claude
```
Puis, dans Claude Code :
```
/module 00
```
Claude lit `CLAUDE.md`, le PRD et le prompt `00-initialisation.md`, fait l'analyse, s'arrête pour validation, puis crée le monorepo.

### Les sessions suivantes
| Commande | Rôle |
|---|---|
| `/module 01` | Démarre ou reprend un module (plan → validation → code → tests → mise à jour du statut) |
| `/verifier 01` | Revue critique du module avant de le déclarer terminé |
| `/status` | Fait le point et met à jour `PROJECT_STATUS.md` |

Ordre conseillé : **00 → 01 → 02 → 03 → 04 → 05 → 06 → 07 → 08 → 09 → 10 → 11 → 12 → 13 → 14 → 15 → 16 → 17 → 18 → 19**, puis les extensions 20 à 23 selon vos besoins. Les prompts 14 et 15 (finances) peuvent être avancés juste après le 07 si l'encaissement est prioritaire.

### Conseils
- **Un module par session**, ou par plusieurs sessions si le module est gros. Utilisez `/clear` entre deux modules : `PROJECT_STATUS.md` sert de mémoire.
- Validez toujours le plan que Claude propose avant qu'il code.
- Lancez `/verifier` avant de passer au module suivant, surtout pour 01 (sécurité), 13 (délibérations) et 15 (paiements).
- Commitez souvent. Si un module part dans une mauvaise direction, `git reset` vers le dernier commit propre.

## Structure
Voir `CLAUDE.md` §4.

## Contenu du kit
```
CLAUDE.md                 Règles du projet, lues automatiquement par Claude Code
PROJECT_STATUS.md         Avancement : point de reprise entre les sessions
docs/PRD.md               Cahier des charges
docs/prompts/             Un prompt détaillé par module (00 à 23)
.claude/commands/         Commandes /module, /status, /verifier
.claude/settings.json     Permissions de Claude Code pour ce projet
docker-compose.yml        PostgreSQL, PostgreSQL de test, Redis, MinIO, Mailpit
.env.example              Variables d'environnement
```
