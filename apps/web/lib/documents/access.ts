import 'server-only';
import type { AuthContext } from '../security/session';
import { ASSOCIATION_TARGETS, DOCUMENT_PERMISSIONS, type AssociationTarget } from './constants';
import { documentError, parseJsonArray } from './shared';

export interface DocumentAccessShape {
  organizationId: string;
  branchId: string | null;
  status: string;
  confidentiality: string;
  isArchived: boolean;
  disposedAt: Date | null;
  accessRoleCodesJson: string;
  category: {
    isSensitive: boolean;
    accessRoleCodesJson: string;
  };
}

export interface AssociationAccessShape {
  entityType: string;
  branchId: string | null;
  isActive: boolean;
}

function hasAnyRole(context: AuthContext, roles: string[]): boolean {
  return roles.length === 0 || roles.some((role) => context.roleCodes.has(role));
}

export function canAccessCategory(
  context: AuthContext,
  category: { isSensitive: boolean; accessRoleCodesJson: string },
): boolean {
  if (!hasAnyRole(context, parseJsonArray(category.accessRoleCodesJson))) return false;
  if (category.isSensitive && !context.permissions.has(DOCUMENT_PERMISSIONS.confidentialView)) {
    return false;
  }
  return true;
}

export function canAccessAssociation(
  context: AuthContext,
  association: AssociationAccessShape,
): boolean {
  if (!association.isActive) return false;
  const target = ASSOCIATION_TARGETS[association.entityType];
  if (!target) return false;
  if (!context.permissions.has(target.permission)) return false;
  if (
    association.branchId &&
    !context.allBranches &&
    !context.branchIds.has(association.branchId)
  ) {
    return false;
  }
  return true;
}

export function canAccessDocument(
  context: AuthContext,
  document: DocumentAccessShape,
  associations: AssociationAccessShape[] = [],
): boolean {
  if (document.organizationId !== context.user.organizationId) return false;
  if (document.branchId && !context.allBranches && !context.branchIds.has(document.branchId)) {
    return false;
  }
  if (!hasAnyRole(context, parseJsonArray(document.accessRoleCodesJson))) return false;
  if (!canAccessCategory(context, document.category)) return false;
  const confidential =
    document.confidentiality === 'CONFIDENTIAL' ||
    document.confidentiality === 'HIGHLY_CONFIDENTIAL';
  if (confidential && !context.permissions.has(DOCUMENT_PERMISSIONS.confidentialView)) return false;
  if (document.disposedAt && !context.permissions.has(DOCUMENT_PERMISSIONS.documentDispose)) {
    return false;
  }
  const activeAssociations = associations.filter((association) => association.isActive);
  if (activeAssociations.length > 0) {
    return activeAssociations.some((association) => canAccessAssociation(context, association));
  }
  return true;
}

export function assertDocumentAccess(
  context: AuthContext,
  document: DocumentAccessShape,
  associations: AssociationAccessShape[] = [],
): void {
  if (!canAccessDocument(context, document, associations)) {
    throw documentError(404, 'document_not_found', 'Document was not found');
  }
}

export function targetFor(entityType: string): AssociationTarget {
  const target = ASSOCIATION_TARGETS[entityType];
  if (!target)
    throw documentError(400, 'invalid_association', 'The association type is not supported');
  return target;
}
