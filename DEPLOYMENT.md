# Mise en ligne d'EDUCORE

Même serveur et même méthode que Sharay Transit, Sharay Espoir, Sharay Immo et DS Group : GitHub → Docker Hub → Kubernetes.

```
git push (main) ─ GitHub Actions : lint, types, tests → images sharaytech/educore-api et educore-web → SSH → kubectl set image

https://educore.sharay.tech ── Ingress (Traefik + cert-manager)
   ├─ /api → educore-api (port 4000) ── PostgreSQL du serveur (base educore : comptes educore_owner + educore_app)
   │                                 └─ educore-redis (port 6379, volume local-path)
   └─ /    → educore-web (port 3000, Next.js)
```

> ⚠️ **Domaine à confirmer** : `educore.sharay.tech` est provisoire. Pour le changer, remplacer l'adresse dans `infrastructure/k8s/educore.yaml` (APP_URL et Ingress) et dans `.github/workflows/ci-cd.yml` (`ADRESSE`).

| Fichier                               | Rôle                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------- |
| `apps/api/Dockerfile`                 | Image de l'API, qui sert aussi aux migrations (contexte : racine du monorepo) |
| `apps/web/Dockerfile`                 | Image du site                                                                 |
| `infrastructure/k8s/educore.yaml`     | Namespace, Redis, API, site, Services, Ingress. **Aucun secret**              |
| `infrastructure/k8s/creer-base.sh`    | Crée la base et ses deux comptes, puis appelle `creer-secrets.sh`             |
| `infrastructure/k8s/creer-secrets.sh` | Crée le Secret `educore-secrets`                                              |
| `.github/workflows/ci-cd.yml`         | Vérifications, images, déploiement                                            |

**Règles**

- On ne touche qu'au namespace `educore`. Rien dans `transit`, `espoir-test`, `immosharay` ni `demo`.
- Ne jamais coller un mot de passe ou une clé dans un message ou un fichier du projet.
- **Deux comptes PostgreSQL** : `educore_owner` applique les migrations ; `educore_app` fait tourner l'application. Il n'est pas propriétaire des tables et n'a pas `BYPASSRLS`, donc la séparation entre établissements (Row Level Security) s'applique toujours à lui. Ne jamais donner à l'application le compte propriétaire.

---

## Étape 0 — Vérifications (lecture seule, ne modifient rien)

Sur le serveur :

```bash
kubectl get clusterissuer                          # doit lister letsencrypt-prod
kubectl get storageclass                           # local-path doit exister
kubectl -n immosharay get deploy immo-backend      # creer-base.sh passe par cette API pour joindre PostgreSQL
kubectl get ns | grep -i educore                   # educore ne doit pas encore exister
```

## Étape 1 — Nom de domaine

Chez le gestionnaire DNS de `sharay.tech` : enregistrement **A** `educore` → adresse IP du serveur (la même que `transit`).
Vérification depuis le PC : `Resolve-DnsName educore.sharay.tech`.

## Étape 2 — Base de données et Secret

Copier les fichiers sur le serveur, depuis le PC (PowerShell, dans le dossier `educore`) :

```powershell
ssh root@<IP> mkdir -p /opt/educore
scp infrastructure\k8s\creer-base.sh infrastructure\k8s\creer-secrets.sh infrastructure\k8s\educore.yaml root@<IP>:/opt/educore/
```

Sur le serveur :

```bash
bash /opt/educore/creer-base.sh
```

Bon résultat : « Compte educore_owner cree », « Compte educore_app cree », « Base educore creee », puis « ✔ Secret educore-secrets enregistré ».
Contrôle : `kubectl -n educore get secret educore-secrets` → colonne `DATA` = `4`.

> PostgreSQL n'est pas à l'adresse habituelle ? Indiquer la bonne : `DB_HOTE=<adresse> bash /opt/educore/creer-base.sh`

**Sauvegarder la clé MFA et la clé des fichiers (obligatoire)** : les afficher **une fois** et les ranger dans un gestionnaire de mots de passe, jamais dans un message ni dans le projet. Sans elles, la MFA des utilisateurs et les signatures/cachets déposés deviennent illisibles.

```bash
kubectl -n educore get secret educore-secrets -o jsonpath='{.data.MFA_ENCRYPTION_KEY}' | base64 -d; echo
kubectl -n educore get secret educore-secrets -o jsonpath='{.data.FILES_ENCRYPTION_KEY}' | base64 -d; echo
clear
```

> Installation déjà faite avant le module 02 : relancer `bash /opt/educore/creer-secrets.sh` (les valeurs existantes sont conservées, la clé des fichiers est ajoutée), puis `kubectl apply -f educore.yaml` (crée le volume `educore-storage-pvc`).

## Étape 3 — Services et adresse

```bash
kubectl apply -f /opt/educore/educore.yaml
kubectl -n educore get pods
```

Redis démarre tout de suite. L'API et le site restent en `ImagePullBackOff` tant que l'étape 4 n'est pas faite : c'est normal.

Dès que le volume de Redis est `Bound`, le protéger contre une suppression accidentelle :

```bash
PV=$(kubectl -n educore get pvc educore-redis-pvc -o jsonpath='{.spec.volumeName}')
kubectl patch pv "$PV" -p '{"spec":{"persistentVolumeReclaimPolicy":"Retain"}}'
```

⚠️ Ne jamais lancer `kubectl delete -f educore.yaml`.

## Étape 4 — Dépôt GitHub et premier déploiement

1. Dépôt GitHub : `https://github.com/sharaytech-beep/educore` (créé le 10/12/2026, branche `main` poussée). Vérifier qu'il est **privé**.
2. Secrets du dépôt (Settings → Secrets and variables → Actions → **Secrets**), mêmes valeurs que pour Transit et Espoir :
   `DOCKERHUB_USERNAME` (= `sharaytech`), `DOCKERHUB_TOKEN`, `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`.
3. Variable du dépôt (même écran, onglet **Variables**) : `DEPLOY_ENABLED` = `true`.
   Tant qu'elle n'existe pas, la CI vérifie le code sans construire d'image ni déployer.
4. Sur le PC :
   ```powershell
   cd educore
   git status                     # vérifier qu'aucun .env, node_modules, .next ni dist n'apparaît
   git push                       # le dépôt distant « origin » est déjà configuré
   # Si « SSL certificate problem » (antivirus ou proxy qui inspecte HTTPS) :
   # git config --local http.sslBackend schannel   (vérification par le magasin de certificats Windows)
   ```
5. Onglet **Actions** : suivre vérifications → images → déploiement. Les migrations s'appliquent seules
   (`kubectl -n educore logs deployment/educore-api -c migrate`).

## Étape 5 — Vérifier

```bash
curl https://educore.sharay.tech/api/v1/health        # {"status":"ok","checks":{"database":"ok","redis":"ok"}}
curl -I https://educore.sharay.tech/                  # HTTP/2 200
```

Dans le navigateur, https://educore.sharay.tech affiche l'état réel des trois services (API, base, Redis).

## Étape 6 — Compte Super Admin

Il n'y a **aucun compte par défaut** (le seed de démonstration est interdit en production). Une seule fois :

```bash
kubectl -n educore exec -it deploy/educore-api -c api -- \
  node node_modules/@educore/database/dist/create-super-admin.js <adresse-email>
```

La commande affiche **une seule fois** un mot de passe temporaire aléatoire (à transmettre de vive voix ou par un canal sûr, jamais par e-mail en clair). À la première connexion, la double authentification puis un nouveau mot de passe sont exigés. Elle refuse si un compte existe déjà pour cette adresse.

### Créer un établissement et son Directeur général

En attendant la console du Super Admin (module 19) :

```bash
kubectl -n educore exec -it deploy/educore-api -c api -- \
  node node_modules/@educore/database/dist/create-institution.js "<Nom de l'établissement>" <email-du-directeur> [Prénom] [Nom]
```

Crée l'établissement, ses rôles par défaut et le compte du Directeur général, et affiche **une seule fois** un mot de passe temporaire. À la première connexion : code reçu par e-mail, puis nouveau mot de passe. Refuse si l'établissement ou l'adresse existe déjà.

### Établissement de démonstration (D-86)

```bash
kubectl -n educore exec -it deploy/educore-api -c api -- \
  node node_modules/@educore/database/dist/seed-demo-institution.js <email-d-un-compte-existant>
```

Crée « IUP-Santé — Démo », séparé du vrai établissement, rempli de données fictives (campus, formation, classe, 12 étudiants, enseignants, emploi du temps, présences, campagne d'admission). Le compte donné en devient Directeur général (il y passe avec le sélecteur d'établissement). Les comptes `prof@`, `etudiant@`, `parent@`, `candidat@iup-demo.test` reçoivent un mot de passe aléatoire affiché **une seule fois**. On peut donner plusieurs adresses : chacune devient Directeur général de la démo (un compte qui n'existe pas encore est créé avec un mot de passe temporaire affiché une seule fois). Relancée sur une démo existante, la commande ajoute seulement les comptes donnés et, s'il manque, l'activité de démonstration : 4 formations de santé, 86 étudiants inscrits de juillet à décembre, 48 candidatures, factures avec échéances, paiements, impayés et résultats validés du semestre 1.

Elle ajoute aussi, une seule fois, les **notes du semestre 1** (maquettes des formations de santé ; au format IUP-Santé : évaluation formative par matière et examen par UE, validés ; notes de chaque étudiant) et retire les anciens résultats saisis sans notes. Les délibérations se calculent ensuite à partir de ces notes, par le vrai workflow (calcul, jury, validation, publication) :

```bash
kubectl -n educore exec -it deploy/educore-api -c api -- node dist/scripts/demo-deliberations.js
```

Relancée, elle ne refait rien pour une classe déjà délibérée avec la règle en vigueur ; si la règle a changé, la délibération est rouverte (motif tracé) et recalculée.

**E-mails** (invitations, mot de passe oublié) : renseigner `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` (question ouverte 7 de `PROJECT_STATUS.md`). Sans SMTP, une invitation renvoie « e-mail non envoyé » et n'est pas créée : rien n'est simulé.

## Sauvegardes

| Quoi                 | Quand       | Comment                                                                                                   |
| -------------------- | ----------- | --------------------------------------------------------------------------------------------------------- |
| Base `educore`       | Chaque jour | `pg_dump` (script automatique à ajouter dans `infrastructure/`, sur le modèle de `sauvegarde-transit.sh`) |
| Fichiers déposés     | Chaque jour | Copie du volume `educore-storage-pvc` (dossier `local-path` sur le nœud), comme `transit-storage-pvc`     |
| Clés MFA et fichiers | Une fois    | Gestionnaire de mots de passe, **à part**                                                                 |

La procédure de restauration est testée avant la mise en production réelle (PRD §17, livrable 15).

---

## Développement local (PC)

```powershell
copy .env.example .env      # puis remplir MFA_ENCRYPTION_KEY et FILES_ENCRYPTION_KEY (openssl rand -base64 32), SUPER_ADMIN_*, SEED_DEMO_PASSWORD
pnpm install
pnpm db:generate
pnpm db:migrate              # base de développement (compte propriétaire educore_owner)
pnpm --filter @educore/database migrate:test   # base des tests d'intégration
pnpm db:seed                 # Super Admin + « Institut A » et « Institut B » avec un directeur chacun
pnpm dev                     # web http://localhost:3000, API http://localhost:4000/api/v1/health
```

Services nécessaires : PostgreSQL et Redis (Mailpit pour lire les e-mails : http://localhost:8025).

- Avec Docker Desktop : `docker compose up -d` crée tout, y compris les deux bases et les deux comptes PostgreSQL.
- Sans Docker, avec un PostgreSQL local : `psql -U postgres -f infrastructure/docker/postgres-init/01-educore.sql`
  crée les comptes `educore_owner` / `educore_app` et les bases `educore` / `educore_test` (mots de passe de développement
  de `.env.example`). Redis : Memurai sous Windows, ou WSL. Sans Redis, `/health` signale la panne mais la connexion fonctionne.

Comptes du seed : directeurs `directeur@institut-a.test` et `directeur@institut-b.test` (mot de passe `SEED_DEMO_PASSWORD`),
Super Admin `SUPER_ADMIN_EMAIL`. Rôles sensibles : la double authentification est configurée à la première connexion.

---

## Dépannage

| Symptôme                                | Commande                                                                                                                                                                       |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ImagePullBackOff`                      | L'image n'est pas encore construite (étape 4), ou `DEPLOY_ENABLED` absent : `kubectl -n educore describe pod <pod>`                                                            |
| `Init:Error` / `Init:CrashLoopBackOff`  | Migrations : `kubectl -n educore logs deployment/educore-api -c migrate`                                                                                                       |
| `CrashLoopBackOff` (API)                | `kubectl -n educore logs deployment/educore-api -c api` (variable manquante : le message liste les problèmes)                                                                  |
| API `Running` mais jamais `Ready`       | La base ou Redis ne répondent pas : `kubectl -n educore exec deploy/educore-api -- node -e "fetch('http://localhost:4000/api/v1/health').then(r=>r.text()).then(console.log)"` |
| Certificat HTTPS non émis               | `kubectl -n educore describe certificate educore-tls` (le DNS de l'étape 1 doit pointer vers le serveur)                                                                       |
| « Trop de requêtes » pour tout le monde | `TRUST_PROXY` doit valoir `true` (c'est le cas dans `educore.yaml`)                                                                                                            |
| Volume Redis en `Pending`               | `kubectl -n educore describe pvc educore-redis-pvc` (classe de stockage)                                                                                                       |
