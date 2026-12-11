'use client';

import { ROLE_SCOPE_LABELS } from '@educore/validation';
import { SelectField } from '@/components/ui/select';
import { fieldError, type ApiError } from '@/lib/api-client';
import { useRoleOptions } from './use-scopes';

export interface RoleChoice {
  roleId: string;
  scopeType: 'institution' | 'campus' | 'department' | 'class';
  scopeId: string;
}

export const EMPTY_ROLE_CHOICE: RoleChoice = { roleId: '', scopeType: 'institution', scopeId: '' };

/** Choix d'un rôle et de sa portée (tout l'établissement, un campus, un département, une classe). */
export function RoleFields({
  value,
  onChange,
  error,
}: {
  value: RoleChoice;
  onChange: (value: RoleChoice) => void;
  error: ApiError | null;
}) {
  const { roles, campuses, departments, classes } = useRoleOptions();
  const scopes = { institution: [], campus: campuses, department: departments, class: classes }[
    value.scopeType
  ];
  return (
    <>
      <SelectField
        label="Rôle *"
        value={value.roleId}
        error={fieldError(error, 'roleId')}
        onChange={(e) => onChange({ ...value, roleId: e.target.value })}
      >
        <option value="">Choisir un rôle…</option>
        {roles.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
            {r.isSensitive ? ' (double authentification)' : ''}
          </option>
        ))}
      </SelectField>
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Portée"
          value={value.scopeType}
          onChange={(e) =>
            onChange({
              ...value,
              scopeType: e.target.value as RoleChoice['scopeType'],
              scopeId: '',
            })
          }
        >
          {(['institution', 'campus', 'department', 'class'] as const).map((s) => (
            <option key={s} value={s}>
              {ROLE_SCOPE_LABELS[s]}
            </option>
          ))}
        </SelectField>
        {value.scopeType !== 'institution' && (
          <SelectField
            label={`${ROLE_SCOPE_LABELS[value.scopeType]} *`}
            value={value.scopeId}
            error={fieldError(error, 'scopeId')}
            onChange={(e) => onChange({ ...value, scopeId: e.target.value })}
          >
            <option value="">Choisir…</option>
            {scopes.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </SelectField>
        )}
      </div>
    </>
  );
}

export function roleBody(choice: RoleChoice) {
  return {
    roleId: choice.roleId,
    scopeType: choice.scopeType,
    scopeId: choice.scopeType === 'institution' ? null : choice.scopeId || null,
  };
}
