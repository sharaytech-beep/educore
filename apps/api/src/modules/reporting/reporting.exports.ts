import { Injectable, type OnModuleInit } from '@nestjs/common';
import { formatFcfa } from '@educore/shared';
import {
  REPORT_CATEGORY_LABELS,
  REPORT_FILTER_LABELS,
  type CompareDto,
  type IndicatorUnit,
  type IndicatorValueDto,
  type ReportDto,
  type ReportScopeDto,
} from '@educore/validation';
import {
  buildWorkbook,
  sheet,
  type ExportColumn,
  type PreparedSheet,
} from '../../core/export/xlsx';
import { esc, longDate, type GeneratedDocument } from '../documents/document-generator';
import { DocumentsService } from '../documents/documents.service';

const TEMPLATE = 'reporting.report';
const fr = (iso: string) => iso.split('-').reverse().join('/');

const NUMBER_FORMAT: Record<IndicatorUnit, string> = {
  count: '#,##0',
  fcfa: '#,##0 "FCFA"',
  percent: '0.0" %"',
  average: '0.00',
};

/** Valeur affichée d'un indicateur, selon son unité. */
export function formatValue(
  value: number | null | undefined,
  unit: IndicatorUnit | 'text',
): string {
  if (value === null || value === undefined) return '—';
  switch (unit) {
    case 'fcfa':
      return formatFcfa(value);
    case 'percent':
      return `${value.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} %`;
    case 'average':
      return value.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    default:
      return value.toLocaleString('fr-FR');
  }
}

/** Ligne de description de la sélection (titre des exports). */
export function scopeLine(scope: Omit<ReportScopeDto, 'from' | 'to'> & Partial<ReportScopeDto>) {
  return [
    scope.academicYear ? `Année ${scope.academicYear.name}` : null,
    scope.from && scope.to ? `du ${fr(scope.from)} au ${fr(scope.to)}` : null,
    scope.campus ? `campus ${scope.campus}` : null,
    scope.program ? `formation ${scope.program}` : null,
    scope.level ? `niveau ${scope.level}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
}

interface Section {
  title: string;
  note: string | null;
  columns: string[];
  rows: string[][];
  /** Barres proportionnelles (répartitions et séries). */
  bars?: number[];
}

interface ReportDocument {
  title: string;
  subtitle: string;
  metrics: Array<[string, string, string, string]>;
  sections: Section[];
}

function ignoredNote(v: IndicatorValueDto): string | null {
  return v.ignoredFilters.length
    ? `Filtre(s) sans effet ici : ${v.ignoredFilters.map((k) => REPORT_FILTER_LABELS[k]).join(', ')}.`
    : null;
}

/**
 * Exports des rapports du module 18 : classeur Excel (une feuille de synthèse, puis une feuille par répartition,
 * courbe ou tableau) et PDF sur le papier à en-tête de l'établissement.
 */
@Injectable()
export class ReportingExports implements OnModuleInit {
  constructor(private readonly documents: DocumentsService) {}

  onModuleInit(): void {
    this.documents.register({
      key: TEMPLATE,
      title: (d: ReportDocument) => d.title,
      body: (d: ReportDocument, ctx) => `
        <p class="ref" style="text-align:left">${esc(d.subtitle)}</p>
        ${
          d.metrics.length
            ? `<table style="font-size:9.5pt">
                 <thead><tr><th>Indicateur</th><th>Valeur</th><th>Année précédente</th><th>Détail</th></tr></thead>
                 <tbody>${d.metrics
                   .map((m) => `<tr>${m.map((v) => `<td>${esc(v)}</td>`).join('')}</tr>`)
                   .join('')}</tbody>
               </table>`
            : ''
        }
        ${d.sections
          .map((s) => {
            const max = Math.max(...(s.bars ?? [0]), 1);
            return `
            <h3 style="margin:14pt 0 4pt;font-size:11pt;color:#142B4A">${esc(s.title)}</h3>
            ${s.note ? `<p class="ref" style="text-align:left">${esc(s.note)}</p>` : ''}
            <table style="font-size:${s.columns.length > 6 ? '8.5pt' : '9.5pt'}">
              <thead><tr>${s.columns.map((c) => `<th>${esc(c)}</th>`).join('')}${s.bars ? '<th style="width:30%"></th>' : ''}</tr></thead>
              <tbody>${
                s.rows.length === 0
                  ? `<tr><td colspan="${s.columns.length + (s.bars ? 1 : 0)}">Aucune donnée.</td></tr>`
                  : s.rows
                      .map(
                        (r, k) =>
                          `<tr>${r.map((v) => `<td>${esc(v)}</td>`).join('')}${
                            s.bars
                              ? `<td><div style="height:7pt;background:#2563EB;border-radius:2pt;width:${Math.max(0, (s.bars[k]! / max) * 100).toFixed(1)}%"></div></td>`
                              : ''
                          }</tr>`,
                      )
                      .join('')
              }</tbody>
            </table>`;
          })
          .join('')}
        <p class="ref">Édité le ${esc(longDate(ctx.issuedOn, ctx.institution.timezone))} · données lues en base au moment de l’édition.</p>`,
    });
  }

  private document(report: ReportDto): ReportDocument {
    const metrics: ReportDocument['metrics'] = [];
    const sections: Section[] = [];
    for (const v of report.indicators) {
      const r = v.result;
      const note = ignoredNote(v);
      if (r.kind === 'metric') {
        metrics.push([
          v.label,
          formatValue(r.value, v.unit),
          v.previous ? `${formatValue(v.previous.value, v.unit)} (${v.previous.yearName})` : '—',
          [r.hint, note].filter(Boolean).join(' '),
        ]);
      } else if (r.kind === 'breakdown') {
        const total = r.rows.reduce((s, x) => s + x.value, 0);
        sections.push({
          title: v.label,
          note,
          columns: ['', 'Valeur', 'Part'],
          rows: r.rows.map((x) => [
            x.label,
            formatValue(x.value, v.unit),
            total ? formatValue(Math.round((x.value * 1000) / total) / 10, 'percent') : '—',
          ]),
          bars: r.rows.map((x) => x.value),
        });
      } else if (r.kind === 'series') {
        sections.push({
          title: v.label,
          note,
          columns: ['Mois', 'Valeur'],
          rows: r.points.map((p) => [p.label, formatValue(p.value, v.unit)]),
          bars: r.points.map((p) => p.value),
        });
      } else if (r.kind === 'table') {
        sections.push({
          title: v.label,
          note,
          columns: r.columns.map((c) => c.label),
          rows: r.rows.map((row) =>
            r.columns.map((c) => {
              const value = row[c.key];
              return typeof value === 'number' || value === null
                ? formatValue(value, c.unit ?? v.unit)
                : String(value ?? '');
            }),
          ),
        });
      }
    }
    return {
      title: `Rapport ${REPORT_CATEGORY_LABELS[report.category].toLowerCase()}`,
      subtitle: scopeLine(report.scope),
      metrics,
      sections,
    };
  }

  pdf(report: ReportDto): Promise<GeneratedDocument> {
    return this.documents.generate({
      template: TEMPLATE,
      data: this.document(report),
      fileName: `rapport-${report.category}-${report.scope.from}-${report.scope.to}.pdf`,
    });
  }

  async xlsx(report: ReportDto): Promise<{ buffer: Buffer; fileName: string }> {
    const metrics = report.indicators.filter((v) => v.result.kind === 'metric');
    const metricColumns: ExportColumn<IndicatorValueDto>[] = [
      { header: 'Indicateur', width: 36, value: (v) => v.label },
      {
        header: 'Valeur',
        width: 18,
        value: (v) => (v.result.kind === 'metric' ? v.result.value : null),
      },
      { header: 'Unité', width: 10, value: (v) => unitLabel(v.unit) },
      { header: 'Année précédente', width: 18, value: (v) => v.previous?.value ?? null },
      {
        header: 'Détail',
        width: 60,
        value: (v) =>
          [v.result.kind === 'metric' ? v.result.hint : null, ignoredNote(v)]
            .filter(Boolean)
            .join(' '),
      },
    ];
    const selection: Array<[string, string]> = [
      ['Rapport', REPORT_CATEGORY_LABELS[report.category]],
      ['Année', report.scope.academicYear?.name ?? '—'],
      ['Du', fr(report.scope.from)],
      ['Au', fr(report.scope.to)],
      ['Campus', report.scope.campus ?? 'Tous'],
      ['Formation', report.scope.program ?? 'Toutes'],
      ['Niveau', report.scope.level ?? 'Tous'],
      [
        'Calculé le',
        new Date(report.computedAt).toLocaleString('fr-FR', { timeZone: 'Africa/Dakar' }),
      ],
    ];
    const sheets: PreparedSheet[] = [
      sheet('Synthèse', metricColumns, metrics),
      sheet(
        'Sélection',
        [
          { header: 'Critère', width: 20, value: (r: [string, string]) => r[0] },
          { header: 'Valeur', width: 60, value: (r: [string, string]) => r[1] },
        ],
        selection,
      ),
    ];
    for (const v of report.indicators) {
      const r = v.result;
      const format = NUMBER_FORMAT[v.unit];
      if (r.kind === 'breakdown') {
        sheets.push(
          sheet(
            v.label,
            [
              { header: v.label, width: 40, value: (x) => x.label },
              { header: unitLabel(v.unit, true), width: 18, value: (x) => x.value, format },
            ],
            r.rows,
          ),
        );
      } else if (r.kind === 'series') {
        sheets.push(
          sheet(
            v.label,
            [
              { header: 'Mois', width: 14, value: (x) => x.period },
              { header: unitLabel(v.unit, true), width: 18, value: (x) => x.value, format },
            ],
            r.points,
          ),
        );
      } else if (r.kind === 'table') {
        sheets.push(
          sheet(
            v.label,
            r.columns.map((c) => ({
              header: c.label,
              width: c.unit === 'text' ? 30 : 16,
              value: (x: (typeof r.rows)[number]) => x[c.key] ?? null,
              format: c.unit && c.unit !== 'text' ? NUMBER_FORMAT[c.unit] : undefined,
            })),
            r.rows,
          ),
        );
      }
    }
    return {
      buffer: await buildWorkbook(sheets),
      fileName: `rapport-${report.category}-${report.scope.from}-${report.scope.to}`,
    };
  }

  async compareXlsx(dto: CompareDto): Promise<{ buffer: Buffer; fileName: string }> {
    type Row = CompareDto['rows'][number];
    const columns: ExportColumn<Row>[] = [
      { header: 'Indicateur', width: 36, value: (r) => r.label },
      { header: 'Unité', width: 10, value: (r) => unitLabel(r.unit) },
      ...dto.years.map((y, k) => ({
        header: y.name,
        width: 16,
        value: (r: Row) => r.values[k] ?? null,
      })),
    ];
    return {
      buffer: await buildWorkbook([sheet('Comparatif', columns, dto.rows)]),
      fileName: `comparatif-${dto.category}`,
    };
  }

  compareDocument(dto: CompareDto): ReportDocument {
    return {
      title: `Comparatif annuel — ${REPORT_CATEGORY_LABELS[dto.category].toLowerCase()}`,
      subtitle: scopeLine({ ...dto.scope, academicYear: null }) || 'Tout l’établissement',
      metrics: [],
      sections: [
        {
          title: 'Indicateurs par année',
          note: null,
          columns: ['Indicateur', ...dto.years.map((y) => y.name)],
          rows: dto.rows.map((r) => [r.label, ...r.values.map((v) => formatValue(v, r.unit))]),
        },
      ],
    };
  }

  comparePdf(dto: CompareDto): Promise<GeneratedDocument> {
    return this.documents.generate({
      template: TEMPLATE,
      data: this.compareDocument(dto),
      fileName: `comparatif-${dto.category}.pdf`,
    });
  }
}

function unitLabel(unit: IndicatorUnit, header = false): string {
  switch (unit) {
    case 'fcfa':
      return header ? 'Montant (FCFA)' : 'FCFA';
    case 'percent':
      return header ? 'Taux (%)' : '%';
    case 'average':
      return header ? 'Moyenne' : '/20';
    default:
      return header ? 'Nombre' : 'nombre';
  }
}
