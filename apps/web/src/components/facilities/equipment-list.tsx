'use client';

import {
  EQUIPMENT_CATEGORIES,
  EQUIPMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUSES,
  EQUIPMENT_STATUS_LABELS,
  type EquipmentRowDto,
} from '@educore/validation';
import { Monitor, Plus } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { DataTable, type DataColumn } from '@/components/ui/data-table';
import { FilterSelect } from '@/components/ui/filter-select';
import { EquipmentDialog, EquipmentStatusBadge, frDate, useFacilitiesOptions } from './common';

/** Inventaire : recherche, filtres serveur, export Excel ; le matériel réformé n'apparaît que sur demande. */
export function EquipmentList() {
  const router = useRouter();
  const search = useSearchParams();
  const options = useFacilitiesOptions();
  const [status, setStatus] = useState('');
  const [category, setCategory] = useState('');
  const [campusId, setCampusId] = useState('');
  const [warranty, setWarranty] = useState(search.get('garantie') === '1' ? 'true' : '');
  const [creating, setCreating] = useState(false);
  const today = new Date().toISOString().slice(0, 10);

  const columns: DataColumn<EquipmentRowDto>[] = [
    {
      key: 'name',
      header: 'Matériel',
      sortKey: 'inventoryNumber',
      render: (r) => (
        <div>
          <p className="font-medium text-navy">{r.name}</p>
          <p className="text-xs text-muted">
            {r.inventoryNumber}
            {r.brand ? ` · ${r.brand}${r.model ? ` ${r.model}` : ''}` : ''}
          </p>
        </div>
      ),
    },
    {
      key: 'category',
      header: 'Catégorie',
      sortKey: 'category',
      render: (r) => EQUIPMENT_CATEGORY_LABELS[r.category],
    },
    {
      key: 'place',
      header: 'Emplacement',
      render: (r) => (
        <div>
          <p className="text-navy">{r.roomName ?? 'En réserve'}</p>
          <p className="text-xs text-muted">
            {[r.buildingName, r.campusName].filter(Boolean).join(' · ')}
          </p>
        </div>
      ),
    },
    {
      key: 'assigned',
      header: 'Attribué à',
      render: (r) => r.assignedUserName ?? <span className="text-muted">—</span>,
    },
    {
      key: 'warranty',
      header: 'Garantie',
      sortKey: 'warrantyEndsOn',
      render: (r) =>
        r.warrantyEndsOn ? (
          <span className={r.warrantyEndsOn < today ? 'text-muted' : 'text-navy'}>
            {r.warrantyEndsOn < today ? 'Expirée le ' : 'Jusqu’au '}
            {frDate(r.warrantyEndsOn)}
          </span>
        ) : (
          <span className="text-muted">—</span>
        ),
    },
    {
      key: 'status',
      header: 'État',
      sortKey: 'status',
      render: (r) => (
        <div className="flex flex-wrap gap-1">
          <EquipmentStatusBadge status={r.status} />
          {r.openIncidents > 0 && <Badge tone="warning">{r.openIncidents} incident(s)</Badge>}
        </div>
      ),
    },
  ];

  const params = {
    status: status || undefined,
    category: category || undefined,
    campusId: campusId || undefined,
    warrantyEnding: warranty || undefined,
  };
  return (
    <>
      <DataTable
        endpoint="/facilities/equipment"
        exportPath="/facilities/equipment/export"
        columns={columns}
        params={params}
        unit="matériel(s)"
        searchPlaceholder="N° d’inventaire, nom, série, salle…"
        onRowClick={(r) => router.push(`/infrastructures/materiel/${r.id}`)}
        filters={
          <>
            <FilterSelect label="État" value={status} onChange={setStatus}>
              <option value="">En service, en réparation, hors service</option>
              {EQUIPMENT_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {EQUIPMENT_STATUS_LABELS[s]}
                </option>
              ))}
            </FilterSelect>
            <FilterSelect label="Catégorie" value={category} onChange={setCategory}>
              <option value="">Toutes les catégories</option>
              {EQUIPMENT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {EQUIPMENT_CATEGORY_LABELS[c]}
                </option>
              ))}
            </FilterSelect>
            {(options.data?.campuses.length ?? 0) > 1 && (
              <FilterSelect label="Campus" value={campusId} onChange={setCampusId}>
                <option value="">Tous les campus</option>
                {options.data?.campuses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </FilterSelect>
            )}
            <FilterSelect label="Garantie" value={warranty} onChange={setWarranty}>
              <option value="">Toutes les garanties</option>
              <option value="true">Fin dans les 60 jours</option>
            </FilterSelect>
          </>
        }
        actions={
          <Button icon={<Plus className="size-4" />} onClick={() => setCreating(true)}>
            Nouveau matériel
          </Button>
        }
        empty={{
          icon: <Monitor className="size-6" />,
          title: 'Aucun matériel',
          description:
            'Inventoriez ordinateurs, vidéoprojecteurs, mobilier ou matériel médical : chacun reçoit un numéro.',
        }}
      />
      {creating && (
        <EquipmentDialog
          onClose={() => setCreating(false)}
          onSaved={(row) => {
            setCreating(false);
            router.push(`/infrastructures/materiel/${row.id}`);
          }}
        />
      )}
    </>
  );
}
