import type { MailMessage } from './mail.service';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

function layout(
  title: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): string {
  const body = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('');
  const button = action
    ? `<p><a href="${escapeHtml(action.url)}" style="background:#670CD7;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="color:#64748B;font-size:12px">Si le bouton ne fonctionne pas, copiez ce lien : ${escapeHtml(action.url)}</p>`
    : '';
  return `<div style="font-family:Inter,Arial,sans-serif;color:#1E0B3D;max-width:560px"><h2>${escapeHtml(title)}</h2>${body}${button}<p style="color:#64748B;font-size:12px">EDUCORE</p></div>`;
}

export function message(
  to: string,
  subject: string,
  paragraphs: string[],
  action?: { label: string; url: string },
): MailMessage {
  const text = [
    ...paragraphs,
    ...(action ? [`${action.label} : ${action.url}`] : []),
    '',
    'EDUCORE',
  ].join('\n\n');
  return { to, subject, text, html: layout(subject, paragraphs, action) };
}

export function passwordResetMail(to: string, url: string): MailMessage {
  return message(
    to,
    'Réinitialisation de votre mot de passe',
    [
      'Vous avez demandé à réinitialiser votre mot de passe EDUCORE.',
      'Ce lien est valable 30 minutes et ne peut servir qu’une fois. Si vous n’êtes pas à l’origine de cette demande, ignorez ce message : votre mot de passe reste inchangé.',
    ],
    { label: 'Choisir un nouveau mot de passe', url },
  );
}

/** Demande d'admission reçue (formulaire du site) : lien pour créer son mot de passe, ou pour se connecter. */
export function applicationReceivedMail(
  to: string,
  institutionName: string,
  number: string,
  setupUrl: string | null,
  loginUrl: string,
): MailMessage {
  return message(
    to,
    `Demande d’admission reçue — ${institutionName}`,
    [
      `Votre demande d’admission à ${institutionName} est bien enregistrée sous le numéro ${number}.`,
      setupUrl
        ? 'Un espace candidat a été créé avec votre adresse e-mail. Choisissez votre mot de passe (lien valable 7 jours) pour suivre votre dossier et y ajouter vos pièces justificatives.'
        : 'Connectez-vous à votre espace candidat avec votre compte habituel pour suivre votre dossier et y ajouter vos pièces justificatives.',
    ],
    setupUrl
      ? { label: 'Créer mon mot de passe', url: setupUrl }
      : { label: 'Accéder à mon espace', url: loginUrl },
  );
}

export function emailVerificationMail(to: string, url: string): MailMessage {
  return message(
    to,
    'Confirmez votre adresse e-mail',
    [
      'Merci de confirmer votre adresse e-mail pour sécuriser votre compte EDUCORE. Ce lien est valable 48 heures.',
    ],
    { label: 'Confirmer mon adresse', url },
  );
}

export function invitationMail(
  to: string,
  institutionName: string,
  roleName: string,
  url: string,
): MailMessage {
  return message(
    to,
    `Invitation à rejoindre ${institutionName} sur EDUCORE`,
    [
      `Vous êtes invité(e) à rejoindre ${institutionName} sur EDUCORE avec le rôle « ${roleName} ».`,
      'Cette invitation est valable 7 jours.',
    ],
    { label: 'Accepter l’invitation', url },
  );
}

export function exceptionalAccessMail(
  to: string,
  institutionName: string,
  reason: string,
  until: string,
): MailMessage {
  return message(to, `Accès exceptionnel à ${institutionName}`, [
    `Un Super Admin de la plateforme a ouvert un accès exceptionnel, en lecture seule, aux données de ${institutionName} jusqu’au ${until}.`,
    `Motif : ${reason}`,
    'Vous pouvez révoquer cet accès à tout moment depuis EDUCORE.',
  ]);
}

/** Code de connexion à usage unique (D-84). Le code est mis en avant dans le HTML, et seul en tête du texte brut. */
export function loginCodeMail(to: string, code: string, minutes: number): MailMessage {
  const subject = `${code} est votre code de connexion EDUCORE`;
  const paragraphs = [
    `Voici votre code de connexion. Il est valable ${minutes} minutes et ne sert qu’une fois.`,
    'Si vous n’êtes pas à l’origine de cette connexion, ne communiquez ce code à personne et changez votre mot de passe : quelqu’un le connaît.',
    'EDUCORE ne vous demandera jamais ce code par téléphone, SMS ou WhatsApp.',
  ];
  const text = [`Code de connexion : ${code}`, ...paragraphs, '', 'EDUCORE'].join('\n\n');
  const html =
    `<div style="font-family:Calibri,Carlito,Arial,sans-serif;color:#1E0B3D;max-width:560px">` +
    `<h2 style="margin:0 0 12px">Votre code de connexion</h2>` +
    `<p>${escapeHtml(paragraphs[0]!)}</p>` +
    `<p style="margin:20px 0;font-size:34px;font-weight:700;letter-spacing:10px;color:#670CD7;background:#F4EEFD;border-radius:10px;padding:16px 20px;text-align:center">${escapeHtml(code)}</p>` +
    paragraphs
      .slice(1)
      .map((p) => `<p style="color:#64748B;font-size:13px">${escapeHtml(p)}</p>`)
      .join('') +
    `<p style="color:#64748B;font-size:12px">EDUCORE</p></div>`;
  return { to, subject, text, html };
}
