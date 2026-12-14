/**
 * Gabarit commun des e-mails EDUCORE (compte, admissions, notifications).
 * HTML en tableaux et styles en ligne : seule forme lue correctement par Gmail, Outlook
 * et les applications mail des téléphones. Toute valeur dynamique passe par `escapeHtml`.
 */

const NIGHT = '#1E0B3D';
const VIOLET = '#670CD7';
const VIOLET_SOFT = '#F4EEFD';
const VIOLET_BORDER = '#E2D3FA';
const VIOLET_ON_DARK = '#C9A8FF';
const PAGE = '#F3F5F9';
const TEXT = '#1E0B3D';
const MUTED = '#64748B';
const WARN = '#F59E0B';
const WARN_SOFT = '#FEF6E4';
const FONT = 'Calibri,Carlito,Arial,Helvetica,sans-serif';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface EmailLayoutInput {
  /** Nom affiché en en-tête et en signature : l'établissement, ou EDUCORE pour les e-mails de compte. */
  brand?: string | null;
  /** Logo intégré (pièce jointe `cid:`) ; à défaut, le nom de la marque est écrit. */
  logoCid?: string | null;
  title: string;
  /** « Bonjour Awa, » ; omis : « Bonjour, » ; false : aucune formule (le texte contient déjà la sienne). */
  greeting?: string | null | false;
  /** Paragraphes en texte simple (échappés ici) ; un saut de ligne simple devient <br>. */
  paragraphs: string[];
  /** Code à usage unique, mis en avant au centre. */
  code?: string | null;
  /** Informations clés, en encadré : [libellé, valeur]. */
  facts?: [string, string][];
  action?: { label: string; url: string } | null;
  /** Encadré orange : début en gras, puis la suite. */
  notice?: { strong: string; text: string } | null;
  /** Petites lignes sous la carte (avant la mention « message automatique »). */
  footnotes?: string[];
}

/** « EDUCORE » en deux couleurs ; autre marque : son nom en blanc. */
function brandMark(brand: string): string {
  if (brand.toUpperCase() === 'EDUCORE') {
    return `<span style="color:#FFFFFF">EDU</span><span style="color:${VIOLET_ON_DARK}">CORE</span>`;
  }
  return `<span style="color:#FFFFFF">${escapeHtml(brand)}</span>`;
}

function paragraph(text: string): string {
  return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6;color:${TEXT}">${escapeHtml(text).replace(/\n/g, '<br>')}</p>`;
}

export function emailLayout(input: EmailLayoutInput): string {
  const brand = input.brand?.trim() || 'EDUCORE';
  const header = input.logoCid
    ? `<table role="presentation" cellpadding="0" cellspacing="0"><tr><td style="background:#FFFFFF;border-radius:10px;padding:8px 12px"><img src="cid:${escapeHtml(input.logoCid)}" alt="${escapeHtml(brand)}" style="display:block;max-height:44px;max-width:200px;border:0"></td></tr></table>`
    : `<span style="font-size:21px;font-weight:bold;letter-spacing:.3px">${brandMark(brand)}</span>`;

  const code = input.code
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px"><tr><td align="center" style="background:${VIOLET_SOFT};border:1px solid ${VIOLET_BORDER};border-radius:12px;padding:22px 8px 22px 18px;font-size:38px;line-height:1;font-weight:bold;letter-spacing:10px;color:${VIOLET};font-family:${FONT}">${escapeHtml(input.code)}</td></tr></table>`
    : '';

  const facts = input.facts?.length
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 18px;background:${VIOLET_SOFT};border:1px solid ${VIOLET_BORDER};border-radius:12px">${input.facts
        .map(
          ([label, value], i) =>
            `<tr><td style="padding:${i === 0 ? 14 : 6}px 18px ${i === input.facts!.length - 1 ? 14 : 6}px;font-size:13px;color:${MUTED};width:42%">${escapeHtml(label)}</td><td style="padding:${i === 0 ? 14 : 6}px 18px ${i === input.facts!.length - 1 ? 14 : 6}px;font-size:15px;font-weight:bold;color:${TEXT}">${escapeHtml(value)}</td></tr>`,
        )
        .join('')}</table>`
    : '';

  const action = input.action
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:10px 0 8px"><tr><td style="background:${VIOLET};border-radius:10px"><a href="${escapeHtml(input.action.url)}" style="display:inline-block;padding:13px 24px;font-size:15px;font-weight:bold;color:#FFFFFF;text-decoration:none;font-family:${FONT}">${escapeHtml(input.action.label)}</a></td></tr></table>` +
      `<p style="margin:10px 0 0;font-size:12px;line-height:1.5;color:${MUTED}">Si le bouton ne fonctionne pas, copiez ce lien dans votre navigateur :<br><a href="${escapeHtml(input.action.url)}" style="color:${VIOLET};word-break:break-all">${escapeHtml(input.action.url)}</a></p>`
    : '';

  const notice = input.notice
    ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:22px"><tr><td style="background:${WARN_SOFT};border-left:4px solid ${WARN};border-radius:6px;padding:13px 16px;font-size:13px;line-height:1.55;color:${TEXT}"><strong>${escapeHtml(input.notice.strong)}</strong> ${escapeHtml(input.notice.text)}</td></tr></table>`
    : '';

  const footnotes = [
    ...(input.footnotes ?? []).map(escapeHtml),
    brand.toUpperCase() === 'EDUCORE'
      ? 'Message automatique d’EDUCORE, merci de ne pas y répondre.'
      : `${escapeHtml(brand)} · message automatique envoyé par EDUCORE, merci de ne pas y répondre.`,
  ].join('<br>');

  return `<!doctype html>
<html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(input.title)}</title></head>
<body style="margin:0;padding:0;background:${PAGE}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${PAGE}"><tr><td align="center" style="padding:28px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#FFFFFF;border-radius:14px;overflow:hidden;font-family:${FONT}">
<tr><td style="background:${NIGHT};padding:20px 28px;border-bottom:4px solid ${VIOLET}">${header}</td></tr>
<tr><td style="padding:30px 28px 28px">
<h1 style="margin:0 0 18px;font-size:23px;line-height:1.3;font-weight:bold;color:${NIGHT};font-family:${FONT}">${escapeHtml(input.title)}</h1>
${input.greeting === false ? '' : paragraph(input.greeting?.trim() || 'Bonjour,')}
${input.paragraphs.map(paragraph).join('')}
${code}${facts}${action}${notice}
</td></tr></table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px"><tr><td style="padding:16px 20px 0;font-family:${FONT};font-size:12px;line-height:1.6;color:${MUTED};text-align:center">${footnotes}</td></tr></table>
</td></tr></table>
</body></html>`;
}
