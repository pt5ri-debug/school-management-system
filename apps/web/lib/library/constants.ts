export const LIBRARY_COPY_STATUSES = [
  'AVAILABLE',
  'ON_LOAN',
  'RESERVED',
  'UNDER_MAINTENANCE',
  'LOST',
  'DAMAGED',
  'WITHDRAWN',
] as const;

export const LIBRARY_COPY_CONDITIONS = ['NEW', 'GOOD', 'FAIR', 'POOR', 'DAMAGED'] as const;

export const LIBRARY_LOAN_STATUSES = ['ACTIVE', 'RETURNED', 'LOST'] as const;

export const LIBRARY_RESERVATION_STATUSES = [
  'WAITING',
  'READY',
  'FULFILLED',
  'CANCELLED',
  'EXPIRED',
] as const;

export const LIBRARY_INCIDENT_TYPES = ['LOST', 'DAMAGED', 'OVERDUE', 'OTHER'] as const;
export const LIBRARY_INCIDENT_STATUSES = ['OPEN', 'INVESTIGATING', 'RESOLVED', 'WAIVED'] as const;

export const LIBRARY_CHARGE_TYPES = ['OVERDUE', 'LOST', 'DAMAGED', 'REPLACEMENT', 'OTHER'] as const;
export const LIBRARY_CHARGE_STATUSES = [
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'INVOICED',
  'DEFERRED',
  'FAILED',
] as const;

export const LIBRARY_BORROWER_TYPES = ['STUDENT', 'STAFF', 'OTHER'] as const;
export const LIBRARY_BORROWER_STATUSES = ['ACTIVE', 'SUSPENDED', 'INACTIVE'] as const;

export const LIBRARY_PERMISSIONS = {
  dashboardView: 'library.dashboard.view',
  settingsManage: 'library.settings.manage',
  catalogView: 'library.catalog.view',
  catalogManage: 'library.catalog.manage',
  copiesView: 'library.copies.view',
  copiesManage: 'library.copies.manage',
  borrowersView: 'library.borrowers.view',
  borrowersManage: 'library.borrowers.manage',
  loansView: 'library.loans.view',
  checkout: 'library.loans.checkout',
  return: 'library.loans.return',
  renew: 'library.loans.renew',
  reservationsView: 'library.reservations.view',
  reservationsManage: 'library.reservations.manage',
  incidentsView: 'library.incidents.view',
  incidentsManage: 'library.incidents.manage',
  chargesApprove: 'library.charges.approve',
  reportsView: 'library.reports.view',
  reportsExport: 'library.reports.export',
  portalView: 'library.portal.view',
  inventoryManage: 'library.inventory.manage',
} as const;

export const LIBRARY_AUDIT_ACTIONS = {
  libraryConfigured: 'library.configured',
  catalogCreated: 'library.catalog_created',
  catalogUpdated: 'library.catalog_updated',
  copyCreated: 'library.copy_created',
  copyStatusChanged: 'library.copy_status_changed',
  borrowerRegistered: 'library.borrower_registered',
  borrowerStatusChanged: 'library.borrower_status_changed',
  loanCreated: 'library.loan_created',
  loanReturned: 'library.loan_returned',
  loanRenewed: 'library.loan_renewed',
  reservationCreated: 'library.reservation_created',
  reservationCancelled: 'library.reservation_cancelled',
  reservationReady: 'library.reservation_ready',
  reservationFulfilled: 'library.reservation_fulfilled',
  incidentReported: 'library.incident_reported',
  incidentResolved: 'library.incident_resolved',
  chargeCreated: 'library.charge_created',
  chargeApproved: 'library.charge_approved',
  chargeRejected: 'library.charge_rejected',
  chargeDeferred: 'library.charge_deferred',
  inventoryAdjusted: 'library.inventory_adjusted',
} as const;

export const LIBRARY_DOCUMENT_PREFIXES = {
  LOAN: 'LOAN',
  RESERVATION: 'RES',
  INCIDENT: 'INC',
  CHARGE: 'CHG',
} as const;

export const LIBRARY_REPORT_TYPES = [
  'CATALOG',
  'AVAILABLE_COPIES',
  'BORROWED',
  'OVERDUE',
  'RESERVATIONS',
  'LOST',
  'DAMAGED',
  'INVENTORY',
  'STUDENT_HISTORY',
  'STAFF_HISTORY',
  'MOST_BORROWED',
  'UNUSED_INVENTORY',
  'ACTIVITY',
  'CHARGE_SUMMARY',
] as const;

export type LibraryCopyStatus = (typeof LIBRARY_COPY_STATUSES)[number];
export type LibraryCopyCondition = (typeof LIBRARY_COPY_CONDITIONS)[number];
export type LibraryLoanStatus = (typeof LIBRARY_LOAN_STATUSES)[number];
export type LibraryReservationStatus = (typeof LIBRARY_RESERVATION_STATUSES)[number];
export type LibraryIncidentType = (typeof LIBRARY_INCIDENT_TYPES)[number];
export type LibraryIncidentStatus = (typeof LIBRARY_INCIDENT_STATUSES)[number];
export type LibraryChargeType = (typeof LIBRARY_CHARGE_TYPES)[number];
export type LibraryChargeStatus = (typeof LIBRARY_CHARGE_STATUSES)[number];
export type LibraryBorrowerType = (typeof LIBRARY_BORROWER_TYPES)[number];
export type LibraryBorrowerStatus = (typeof LIBRARY_BORROWER_STATUSES)[number];
export type LibraryReportType = (typeof LIBRARY_REPORT_TYPES)[number];
