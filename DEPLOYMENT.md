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

**Sauvegarder la clé MFA (obligatoire)** : l'afficher **une fois** et la ranger dans un gestionnaire de mots de passe, jamais dans un message ni dans le projet.

```bash
kubectl -n educore get secret educore-secrets -o jsonpath='{.data.MFA_ENCRYPTION_KEY}' | base64 -d; echo
clear
```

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

1. Créer un dépôt **privé** sur GitHub (ex. `educore`).
2. Secrets du dépôt (Settings → Secrets and variables → Actions → **Secrets**), mêmes valeurs que pour Transit et Espoir :
   `DOCKERHUB_USERNAME` (= `sharaytech`), `DOCKERHUB_TOKEN`, `SERVER_HOST`, `SERVER_USER`, `SERVER_SSH_KEY`.
3. Variable du dépôt (même écran, onglet **Variables**) : `DEPLOY_ENABLED` = `true`.
   Tant qu'elle n'existe pas, la CI vérifie le code sans construire d'image ni déployer.
4. Sur le PC :
   ```powershell
   cd educore
   git status                     # vérifier qu'aucun .env, node_modules, .next ni dist n'apparaît
   git remote add origin https://github.com/<COMPTE>/educore.git
   git push -u origin main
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

Il arrive avec le module 01 : un script de création interactif, avec un mot de passe saisi en masqué. Il n'y a pas de compte par défaut.

## Sauvegardes

| Quoi                | Quand                              | Comment                                                                                                   |
| ------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Base `educore`      | Chaque jour                        | `pg_dump` (script automatique à ajouter dans `infrastructure/`, sur le modèle de `sauvegarde-transit.sh`) |
| Fichiers (S3/MinIO) | Chaque jour, à partir du module 02 | Copie du bucket                                                                                           |
| Clé MFA             | Une fois                           | Gestionnaire de mots de passe, **à part**                                                                 |

La procédure de restauration est testée avant la mise en production réelle (PRD §17, livrable 15).

---

## Développement local (PC)

```powershell
copy .env.example .env      # puis remplir les valeurs
pnpm install
pnpm db:generate
pnpm dev                     # web http://localhost:3000, API http://localhost:4000/api/v1/health
```

Services nécessaires : PostgreSQL et Redis. Avec Docker Desktop : `docker compose up -d` (PostgreSQL, Redis, MinIO, Mailpit).
Sans Docker : un PostgreSQL local (déclarer son adresse dans `DATABASE_URL`) et un Redis (Memurai sous Windows, ou WSL).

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
