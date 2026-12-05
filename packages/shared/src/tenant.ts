/** Every tenant-owned record is scoped to exactly one organization. */
export interface OrganizationScope {
  organizationId: string;
}

/** Branch-scoped records must always carry both identifiers. */
export interface BranchScope extends OrganizationScope {
  branchId: string;
}

export function isBranchScope(scope: OrganizationScope | BranchScope): scope is BranchScope {
  return (
    typeof (scope as BranchScope).branchId === 'string' &&
    (scope as BranchScope).branchId.length > 0
  );
}
