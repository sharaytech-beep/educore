'use client';

import type { CampusDto, DepartmentDto, PaginatedResult, RoleDto } from '@educore/validation';
import { useApi } from '@/lib/use-api';

/** Rôles et portées possibles (campus, départements) pour attribuer un rôle ou inviter. */
export function useRoleOptions(enabled = true) {
  const roles = useApi<RoleDto[]>(enabled ? '/roles' : null);
  const campuses = useApi<PaginatedResult<CampusDto>>(
    enabled ? '/campuses?pageSize=100&sort=name' : null,
  );
  const departments = useApi<PaginatedResult<DepartmentDto>>(
    enabled ? '/departments?pageSize=100&sort=name' : null,
  );
  return {
    roles: roles.data ?? [],
    campuses: campuses.data?.data ?? [],
    departments: departments.data?.data ?? [],
    loading: roles.loading,
  };
}
