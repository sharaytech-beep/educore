#!/usr/bin/env bash
# Crée (ou met à jour) le Secret Kubernetes « educore-secrets » :
#   DATABASE_URL             compte APPLICATIF (soumis à la Row Level Security)
#   DATABASE_URL_MIGRATIONS  compte PROPRIÉTAIRE du schéma (utilisé seulement par le conteneur « migrate »)
#   MFA_ENCRYPTION_KEY       clé de chiffrement des secrets MFA (JAMAIS remplacée une fois enregistrée)
#   FILES_ENCRYPTION_KEY     clé de chiffrement des signatures et cachets (JAMAIS remplacée une fois enregistrée)
#
# Les valeurs sont lues au clavier (masquées) ou dans l'environnement. Elles ne sont écrites NI dans un fichier,
# NI dans le dépôt, NI affichées, et ne passent pas en argument de commande (envoyées à kubectl par l'entrée standard).
#
# Usage normal : appelé par creer-base.sh. À la main :  bash creer-secrets.sh
set -euo pipefail

NAMESPACE="${NAMESPACE:-educore}"
NOM_SECRET="educore-secrets"

echec() { echo "✘ $*" >&2; exit 1; }

demander() {          # demander VARIABLE "Question" [valeur par défaut]   (réponse visible : ce n'est pas un secret)
  local variable="$1" question="$2" defaut="${3:-}" reponse
  if [ -z "${!variable:-}" ]; then
    if [ -t 0 ]; then
      read -r -p "${question}${defaut:+ [${defaut}]} : " reponse
      printf -v "$variable" '%s' "${reponse:-$defaut}"
    else
      printf -v "$variable" '%s' "$defaut"
    fi
  fi
  [ -n "${!variable}" ] || echec "Valeur obligatoire : ${question} (définissez la variable ${variable})"
}
demander_secret() {   # demander_secret VARIABLE "Question"   (réponse masquée)
  local variable="$1" question="$2" reponse
  if [ -z "${!variable:-}" ] && [ -t 0 ]; then
    read -r -s -p "${question} : " reponse
    echo
    printf -v "$variable" '%s' "$reponse"
  fi
  [ -n "${!variable:-}" ] || echec "Valeur obligatoire : ${question} (définissez la variable ${variable})"
}
exiger() {            # exiger VARIABLE "Description" 'motif' "explication"
  [[ "${!1}" =~ $3 ]] || echec "$2 : $4"
}
existant() {          # existant CLE : valeur déjà enregistrée dans le Secret, ou vide
  kubectl -n "$NAMESPACE" get secret "$NOM_SECRET" -o jsonpath="{.data.$1}" 2>/dev/null | base64 -d 2>/dev/null || true
}

command -v kubectl >/dev/null 2>&1 || echec "kubectl est introuvable sur cette machine."
command -v openssl >/dev/null 2>&1 || echec "openssl est introuvable sur cette machine."

demander DB_HOTE "Adresse de PostgreSQL, telle que le cluster la voit"
demander DB_PORT "Port de PostgreSQL" 5432
demander DB_NOM "Nom de la base" educore
demander DB_COMPTE_APP "Compte applicatif" educore_app
demander_secret DB_MDP_APP "Mot de passe du compte ${DB_COMPTE_APP}"
demander DB_COMPTE_OWNER "Compte propriétaire (migrations)" educore_owner
demander_secret DB_MDP_OWNER "Mot de passe du compte ${DB_COMPTE_OWNER}"

MOTIF_MDP="12 caractères minimum, lettres et chiffres seulement (un caractère spécial casserait l'adresse de connexion)."
exiger DB_HOTE "L'adresse" '^[A-Za-z0-9.-]+$' "lettres, chiffres, points et tirets seulement."
exiger DB_PORT "Le port" '^[0-9]{2,5}$' "un nombre."
exiger DB_NOM "Le nom de la base" '^[a-z0-9_]+$' "minuscules, chiffres et _ seulement."
exiger DB_COMPTE_APP "Le compte applicatif" '^[a-z0-9_]+$' "minuscules, chiffres et _ seulement."
exiger DB_COMPTE_OWNER "Le compte propriétaire" '^[a-z0-9_]+$' "minuscules, chiffres et _ seulement."
exiger DB_MDP_APP "Le mot de passe applicatif" '^[A-Za-z0-9]{12,}$' "$MOTIF_MDP"
exiger DB_MDP_OWNER "Le mot de passe propriétaire" '^[A-Za-z0-9]{12,}$' "$MOTIF_MDP"

# Clé MFA : JAMAIS remplacée une fois enregistrée (une autre clé rendrait illisibles les secrets MFA des utilisateurs)
CLE_EXISTANTE="$(existant MFA_ENCRYPTION_KEY)"
if [ -n "$CLE_EXISTANTE" ]; then
  if [ -n "${MFA_ENCRYPTION_KEY:-}" ] && [ "$MFA_ENCRYPTION_KEY" != "$CLE_EXISTANTE" ]; then
    echec "Une clé MFA est déjà enregistrée et diffère de celle fournie. Refus : la remplacer bloquerait la MFA de tous les utilisateurs."
  fi
  MFA_ENCRYPTION_KEY="$CLE_EXISTANTE"
  echo "Clé MFA existante conservée."
elif [ -z "${MFA_ENCRYPTION_KEY:-}" ]; then
  MFA_ENCRYPTION_KEY="$(openssl rand -base64 32)"
  echo "Nouvelle clé MFA générée. ➜ Sauvegardez-la À PART (voir DEPLOYMENT.md)."
fi

# Clé des fichiers : même règle (une autre clé rendrait illisibles les signatures et cachets déjà déposés)
CLE_FICHIERS_EXISTANTE="$(existant FILES_ENCRYPTION_KEY)"
if [ -n "$CLE_FICHIERS_EXISTANTE" ]; then
  if [ -n "${FILES_ENCRYPTION_KEY:-}" ] && [ "$FILES_ENCRYPTION_KEY" != "$CLE_FICHIERS_EXISTANTE" ]; then
    echec "Une clé des fichiers est déjà enregistrée et diffère de celle fournie. Refus : la remplacer rendrait illisibles les signatures et cachets."
  fi
  FILES_ENCRYPTION_KEY="$CLE_FICHIERS_EXISTANTE"
  echo "Clé des fichiers existante conservée."
elif [ -z "${FILES_ENCRYPTION_KEY:-}" ]; then
  FILES_ENCRYPTION_KEY="$(openssl rand -base64 32)"
  echo "Nouvelle clé des fichiers générée. ➜ Sauvegardez-la À PART (voir DEPLOYMENT.md)."
fi

kubectl get namespace "$NAMESPACE" >/dev/null 2>&1 || kubectl create namespace "$NAMESPACE" >/dev/null

# Mot de passe SMTP déjà enregistré (posé à part, voir DEPLOYMENT.md) : conservé.
SMTP_EXISTANT="$(existant SMTP_PASSWORD)"

kubectl apply -f - >/dev/null <<YAML
apiVersion: v1
kind: Secret
metadata:
  name: ${NOM_SECRET}
  namespace: ${NAMESPACE}
type: Opaque
stringData:
  DATABASE_URL: "postgresql://${DB_COMPTE_APP}:${DB_MDP_APP}@${DB_HOTE}:${DB_PORT}/${DB_NOM}?schema=public"
  DATABASE_URL_MIGRATIONS: "postgresql://${DB_COMPTE_OWNER}:${DB_MDP_OWNER}@${DB_HOTE}:${DB_PORT}/${DB_NOM}?schema=public"
  MFA_ENCRYPTION_KEY: "${MFA_ENCRYPTION_KEY}"
  FILES_ENCRYPTION_KEY: "${FILES_ENCRYPTION_KEY}"
${SMTP_EXISTANT:+  SMTP_PASSWORD: "${SMTP_EXISTANT}"}
YAML

echo "✔ Secret ${NOM_SECRET} enregistré dans le namespace ${NAMESPACE} (valeurs non affichées)."
echo "  Pour qu'un déploiement déjà en cours les prenne en compte :  kubectl -n ${NAMESPACE} rollout restart deployment/educore-api"
