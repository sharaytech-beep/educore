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
    ? `<p><a href="${escapeHtml(action.url)}" style="background:#2563EB;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">${escapeHtml(action.label)}</a></p><p style="color:#64748B;font-size:12px">Si le bouton ne fonctionne pas, copiez ce lien : ${escapeHtml(action.url)}</p>`
    : '';
  return `<div style="font-family:Inter,Arial,sans-serif;color:#142B4A;max-width:560px"><h2>${escapeHtml(title)}</h2>${body}${button}<p style="color:#64748B;font-size:12px">EDUCORE</p></div>`;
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
