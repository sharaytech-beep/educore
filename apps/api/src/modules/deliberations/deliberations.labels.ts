import { Injectable, type OnModuleInit } from '@nestjs/common';
import type { Prisma } from '@educore/database';
import { DomainEventsService } from '../../core/events/domain-events.service';
import { AcademicsDomainEvents, type LabelsRenamedPayload } from '../academics/academics.events';
import { DeliberationsRepository } from './deliberations.repository';
import type { DeliberationSnapshot, ResultDetails } from './deliberations.service';

const CONSUMER = 'deliberations.labels';

/**
 * Remplace, dans la structure figée d'une délibération, les intitulés des UE et matières renommées (D-102).
 * Renvoie `null` si rien ne change. Les notes, moyennes et décisions ne sont pas touchées.
 */
export function relabelSnapshot(
  snapshot: DeliberationSnapshot,
  payload: Pick<LabelsRenamedPayload, 'units' | 'lines'> & { unitCodes?: Record<string, string> },
): DeliberationSnapshot | null {
  let changed = false;
  const structure = (snapshot.structure ?? []).map((period) => ({
    ...period,
    units: period.units.map((unit) => {
      const name = payload.units[unit.id];
      const code = payload.unitCodes?.[unit.id];
      if (name !== undefined && name !== unit.name) changed = true;
      if (code !== undefined && code !== unit.code) changed = true;
      return {
        ...unit,
        name: name ?? unit.name,
        code: code ?? unit.code,
        subjects: unit.subjects.map((line) => {
          const lineName = payload.lines[line.lineId];
          if (lineName === undefined || lineName === line.name) return line;
          changed = true;
          return { ...line, name: lineName };
        }),
      };
    }),
  }));
  return changed ? { ...snapshot, structure } : null;
}

/**
 * Abonné à `academics.labels_renamed` (module 04) : les relevés et bulletins lisent les intitulés dans la
 * structure figée de la délibération ; on la corrige pour que les prochains documents portent les vrais noms.
 * Les documents déjà émis restent tels quels (il faut les révoquer puis les émettre à nouveau).
 */
@Injectable()
export class DeliberationLabelsSync implements OnModuleInit {
  constructor(
    private readonly events: DomainEventsService,
    private readonly repository: DeliberationsRepository,
  ) {}

  onModuleInit(): void {
    this.events.subscribe<LabelsRenamedPayload>(
      AcademicsDomainEvents.labelsRenamed,
      CONSUMER,
      async (event, tx) => {
        for (const row of await this.repository.snapshots(tx)) {
          const next = relabelSnapshot(row.stats as unknown as DeliberationSnapshot, event.payload);
          if (!next) continue;
          await this.repository.updateSnapshot(
            tx,
            row.id,
            next as unknown as Prisma.InputJsonValue,
          );
          // Codes d'UE recopiés dans chaque résultat (report des UE acquises d'une année à l'autre).
          const codes = event.payload.unitCodes ?? {};
          if (Object.keys(codes).length === 0) continue;
          await this.repository.allowRelabel(tx);
          for (const r of await this.repository.resultDetails(tx, row.id)) {
            const details = r.details as unknown as ResultDetails | null;
            if (!details?.unitCodes) continue;
            let touched = false;
            const unitCodes = { ...details.unitCodes };
            for (const [id, code] of Object.entries(codes)) {
              if (unitCodes[id] !== undefined && unitCodes[id] !== code) {
                unitCodes[id] = code;
                touched = true;
              }
            }
            if (touched) {
              await this.repository.updateResultDetails(tx, r.id, {
                ...details,
                unitCodes,
              } as unknown as Prisma.InputJsonValue);
            }
          }
        }
      },
    );
  }
}
