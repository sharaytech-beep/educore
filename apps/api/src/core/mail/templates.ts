import { emailLayout, type EmailLayoutInput } from './layout';
import type { MailMessage } from './mail.service';

const greet = (firstName?: string | null) =>
  firstName?.trim() ? `Bonjour ${firstName.trim()},` : 'Bonjour,';

/** Version texte brut du même message, pour les messageries qui n'affichent pas le HTML. */
function plainText(input: EmailLayoutInput): string {
  const brand = input.brand?.trim() || 'EDUCORE';
  return [
    ...(input.greeting === false ? [] : [input.greeting?.trim() || 'Bonjour,']),
    ...input.paragraphs,
    ...(input.code ? [`Code : ${input.code}`] : []),
    ...(input.facts ?? []).map(([label, value]) => `${label} : ${value}`),
    ...(input.action ? [`${input.action.label} : ${input.action.url}`] : []),
    ...(input.notice ? [`${input.notice.strong} ${input.notice.text}`] : []),
    '',
    brand,
  ].join('\n\n');
}

export function mail(to: string, subject: string, input: EmailLayoutInput): MailMessage {
  return { to, subject, text: plainText(input), html: emailLayout(input) };
}

/** Message simple (titre = objet), conservé pour les appels existants. */
export function message(
  to: string,
  subject: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): MailMessage {
  return mail(to, subject, { title: subject, paragraphs, action });
}

export function passwordResetMail(to: string, url: string, firstName?: string | null): MailMessage {
  return mail(to, 'Réinitialisation de votre mot de passe', {
    title: 'Réinitialiser votre mot de passe',
    greeting: greet(firstName),
    paragraphs: [
      'Vous avez demandé à réinitialiser le mot de passe de votre compte EDUCORE. Cliquez sur le bouton ci-dessous pour en choisir un nouveau.',
      'Ce lien est valable 30 minutes et ne sert qu’une fois.',
    ],
    action: { label: 'Choisir un nouveau mot de passe', url },
    notice: {
      strong: 'Ce n’est pas vous ?',
      text: 'Ignorez ce message : votre mot de passe reste inchangé.',
    },
  });
}

/** Demande d'admission reçue (formulaire du site) : lien pour créer son mot de passe, ou pour se connecter. */
export function applicationReceivedMail(
  to: string,
  institutionName: string,
  number: string,
  setupUrl: string | null,
  loginUrl: string,
  details?: { firstName?: string | null; program?: string | null; logoCid?: string | null },
): MailMessage {
  const facts: [string, string][] = [['Numéro de dossier', number]];
  if (details?.program) facts.push(['Formation demandée', details.program]);
  return mail(to, `Demande d’admission reçue — ${institutionName}`, {
    brand: institutionName,
    logoCid: details?.logoCid,
    title: 'Votre demande d’admission est bien reçue',
    greeting: greet(details?.firstName),
    paragraphs: [
      `Merci pour votre intérêt pour ${institutionName}. Votre demande d’admission est enregistrée : notre équipe va l’étudier et reviendra vers vous.`,
      setupUrl
        ? 'Un espace candidat a été créé avec votre adresse e-mail. Choisissez votre mot de passe pour suivre votre dossier et y ajouter vos pièces justificatives (lien valable 7 jours).'
        : 'Connectez-vous à votre espace candidat avec votre compte habituel pour suivre votre dossier et y ajouter vos pièces justificatives.',
    ],
    facts,
    action: setupUrl
      ? { label: 'Créer mon mot de passe', url: setupUrl }
      : { label: 'Accéder à mon espace', url: loginUrl },
    footnotes: ['Gardez votre numéro de dossier : il vous sera demandé pour toute question.'],
  });
}

export function emailVerificationMail(
  to: string,
  url: string,
  firstName?: string | null,
): MailMessage {
  return mail(to, 'Confirmez votre adresse e-mail', {
    title: 'Confirmez votre adresse e-mail',
    greeting: greet(firstName),
    paragraphs: [
      'Merci de confirmer votre adresse e-mail pour sécuriser votre compte EDUCORE. Ce lien est valable 48 heures.',
    ],
    action: { label: 'Confirmer mon adresse', url },
  });
}

export function invitationMail(
  to: string,
  institutionName: string,
  roleName: string,
  url: string,
): MailMessage {
  return mail(to, `Invitation à rejoindre ${institutionName} sur EDUCORE`, {
    brand: institutionName,
    title: `Rejoignez ${institutionName}`,
    paragraphs: [
      `Vous êtes invité(e) à rejoindre ${institutionName} sur EDUCORE, la plateforme de gestion de l’établissement.`,
      'Cliquez sur le bouton ci-dessous pour accepter l’invitation et choisir votre mot de passe.',
    ],
    facts: [
      ['Établissement', institutionName],
      ['Rôle', roleName],
      ['Valable', '7 jours'],
    ],
    action: { label: 'Accepter l’invitation', url },
  });
}

/** Invitation envoyée depuis la fiche d'un étudiant : création du compte de l'espace étudiant. */
export function studentSpaceInvitationMail(
  to: string,
  institutionName: string,
  url: string,
): MailMessage {
  return mail(to, `Votre espace étudiant ${institutionName}`, {
    brand: institutionName,
    title: 'Votre espace étudiant est prêt',
    paragraphs: [
      `${institutionName} vous ouvre votre espace étudiant sur EDUCORE : emploi du temps, notes, absences, factures et documents.`,
      'Cliquez sur le bouton ci-dessous pour créer votre compte et choisir votre mot de passe. Vous vous connecterez ensuite avec cette adresse e-mail et ce mot de passe.',
    ],
    facts: [
      ['Établissement', institutionName],
      ['Adresse de connexion', to],
      ['Valable', '7 jours'],
    ],
    action: { label: 'Créer mon compte', url },
  });
}

/** Compte existant relié à un dossier étudiant : l'espace étudiant s'ouvre avec les identifiants habituels. */
export function studentSpaceOpenedMail(
  to: string,
  institutionName: string,
  url: string,
): MailMessage {
  return mail(to, `Votre espace étudiant ${institutionName}`, {
    brand: institutionName,
    title: 'Votre espace étudiant est ouvert',
    paragraphs: [
      `Votre compte EDUCORE est maintenant relié à votre dossier étudiant de ${institutionName}.`,
      'Connectez-vous avec votre adresse e-mail et votre mot de passe habituels pour retrouver votre espace étudiant.',
    ],
    facts: [
      ['Établissement', institutionName],
      ['Adresse de connexion', to],
    ],
    action: { label: 'Ouvrir mon espace', url },
  });
}

export function exceptionalAccessMail(
  to: string,
  institutionName: string,
  reason: string,
  until: string,
): MailMessage {
  return mail(to, `Accès exceptionnel à ${institutionName}`, {
    brand: institutionName,
    title: 'Accès exceptionnel ouvert',
    paragraphs: [
      `Un Super Admin de la plateforme a ouvert un accès exceptionnel, en lecture seule, aux données de ${institutionName}.`,
    ],
    facts: [
      ['Motif', reason],
      ['Jusqu’au', until],
    ],
    notice: {
      strong: 'Vous gardez la main :',
      text: 'vous pouvez révoquer cet accès à tout moment depuis EDUCORE.',
    },
  });
}

/** Code de connexion à usage unique (D-84) : le code est mis en avant, et seul en tête du texte brut. */
export function loginCodeMail(
  to: string,
  code: string,
  minutes: number,
  firstName?: string | null,
): MailMessage {
  const subject = `${code} est votre code de connexion EDUCORE`;
  const html = emailLayout({
    title: 'Votre code de connexion',
    greeting: greet(firstName),
    paragraphs: [
      `Saisissez ce code pour terminer votre connexion à EDUCORE. Il expire dans ${minutes} minutes et ne sert qu’une fois.`,
    ],
    code,
    footnotes: ['EDUCORE ne vous demandera jamais ce code par téléphone, SMS ou WhatsApp.'],
    notice: {
      strong: 'Ce n’est pas vous ?',
      text: 'Ne communiquez ce code à personne et changez votre mot de passe : quelqu’un le connaît.',
    },
  });
  const text = [
    `Code de connexion : ${code}`,
    `Il est valable ${minutes} minutes et ne sert qu’une fois.`,
    'Si vous n’êtes pas à l’origine de cette connexion, ne communiquez ce code à personne et changez votre mot de passe : quelqu’un le connaît.',
    'EDUCORE ne vous demandera jamais ce code par téléphone, SMS ou WhatsApp.',
    '',
    'EDUCORE',
  ].join('\n\n');
  return { to, subject, text, html };
}
