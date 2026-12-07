export const TRANSPORTATION_VEHICLE_STATUSES = [
  'ACTIVE',
  'INACTIVE',
  'UNDER_MAINTENANCE',
  'OUT_OF_SERVICE',
  'RETIRED',
] as const;
export type TransportationVehicleStatus = (typeof TRANSPORTATION_VEHICLE_STATUSES)[number];

export const TRANSPORTATION_STAFF_TYPES = ['DRIVER', 'SUPERVISOR'] as const;
export type TransportationStaffType = (typeof TRANSPORTATION_STAFF_TYPES)[number];

export const TRANSPORTATION_STAFF_STATUSES = ['ACTIVE', 'SUSPENDED', 'INACTIVE'] as const;
export type TransportationStaffStatus = (typeof TRANSPORTATION_STAFF_STATUSES)[number];

export const TRANSPORTATION_ROUTE_DIRECTIONS = ['MORNING', 'AFTERNOON', 'BOTH'] as const;
export type TransportationRouteDirection = (typeof TRANSPORTATION_ROUTE_DIRECTIONS)[number];

export const TRANSPORTATION_ROUTE_STATUSES = ['ACTIVE', 'INACTIVE', 'SUSPENDED'] as const;
export type TransportationRouteStatus = (typeof TRANSPORTATION_ROUTE_STATUSES)[number];

export const TRANSPORTATION_SERVICE_PERIODS = ['MORNING', 'AFTERNOON', 'BOTH'] as const;
export type TransportationServicePeriod = (typeof TRANSPORTATION_SERVICE_PERIODS)[number];

export const TRANSPORTATION_SUBSCRIPTION_STATUSES = [
  'PENDING_APPROVAL',
  'ACTIVE',
  'SUSPENDED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type TransportationSubscriptionStatus =
  (typeof TRANSPORTATION_SUBSCRIPTION_STATUSES)[number];

export const TRANSPORTATION_TRIP_STATUSES = [
  'PLANNED',
  'READY',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
  'INTERRUPTED',
] as const;
export type TransportationTripStatus = (typeof TRANSPORTATION_TRIP_STATUSES)[number];

export const TRANSPORTATION_TRIP_STUDENT_STATUSES = [
  'EXPECTED',
  'BOARDED',
  'DROPPED_OFF',
  'NOT_BOARDED',
  'ABSENT',
  'ALTERNATIVE_ARRANGEMENT',
  'EXCEPTION',
] as const;
export type TransportationTripStudentStatus = (typeof TRANSPORTATION_TRIP_STUDENT_STATUSES)[number];

export const TRANSPORTATION_MOVEMENT_EVENTS = [
  'EXPECTED',
  'BOARDED',
  'NOT_BOARDED',
  'DROPPED_OFF',
  'ABSENT',
  'ALTERNATIVE_ARRANGEMENT',
  'EXCEPTION',
] as const;
export type TransportationMovementEvent = (typeof TRANSPORTATION_MOVEMENT_EVENTS)[number];

export const TRANSPORTATION_INCIDENT_TYPES = [
  'STUDENT_NOT_PRESENT',
  'MISSED_STOP',
  'UNAUTHORIZED_PICKUP_CHANGE',
  'VEHICLE_BREAKDOWN',
  'DRIVER_REPLACEMENT',
  'ROUTE_DISRUPTION',
  'STUDENT_ILLNESS_OR_INJURY',
  'GUARDIAN_NOTIFICATION',
  'OTHER',
] as const;
export type TransportationIncidentType = (typeof TRANSPORTATION_INCIDENT_TYPES)[number];

export const TRANSPORTATION_INCIDENT_STATUSES = [
  'OPEN',
  'ESCALATED',
  'UNDER_REVIEW',
  'RESOLVED',
  'CLOSED',
] as const;
export type TransportationIncidentStatus = (typeof TRANSPORTATION_INCIDENT_STATUSES)[number];

export const TRANSPORTATION_INCIDENT_SEVERITIES = ['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'] as const;
export type TransportationIncidentSeverity = (typeof TRANSPORTATION_INCIDENT_SEVERITIES)[number];

export const TRANSPORTATION_MAINTENANCE_TYPES = ['PREVENTIVE', 'REPAIR', 'INSPECTION'] as const;
export type TransportationMaintenanceType = (typeof TRANSPORTATION_MAINTENANCE_TYPES)[number];

export const TRANSPORTATION_MAINTENANCE_STATUSES = [
  'SCHEDULED',
  'IN_PROGRESS',
  'COMPLETED',
  'CANCELLED',
] as const;
export type TransportationMaintenanceStatus = (typeof TRANSPORTATION_MAINTENANCE_STATUSES)[number];

export const TRANSPORTATION_BILLING_CYCLES = ['MONTHLY', 'TERM', 'ANNUAL'] as const;
export type TransportationBillingCycle = (typeof TRANSPORTATION_BILLING_CYCLES)[number];

export const TRANSPORTATION_CHARGE_STATUSES = [
  'PENDING_APPROVAL',
  'INVOICED',
  'REJECTED',
  'FAILED',
] as const;
export type TransportationChargeStatus = (typeof TRANSPORTATION_CHARGE_STATUSES)[number];

export const TRANSPORTATION_REPORT_TYPES = [
  'VEHICLES',
  'VEHICLE_AVAILABILITY',
  'STAFF_ASSIGNMENTS',
  'ROUTES',
  'SUBSCRIPTIONS',
  'PASSENGER_ALLOCATION',
  'DAILY_TRIPS',
  'TRIP_OUTCOMES',
  'MOVEMENTS',
  'RECONCILIATION',
  'INCIDENTS',
  'MAINTENANCE',
  'FEES',
] as const;
export type TransportationReportType = (typeof TRANSPORTATION_REPORT_TYPES)[number];

export const TRANSPORTATION_PERMISSIONS = {
  dashboardView: 'transportation.dashboard.view',
  settingsManage: 'transportation.settings.manage',
  vehiclesView: 'transportation.vehicles.view',
  vehiclesManage: 'transportation.vehicles.manage',
  staffView: 'transportation.staff.view',
  staffManage: 'transportation.staff.manage',
  routesView: 'transportation.routes.view',
  routesManage: 'transportation.routes.manage',
  subscriptionsView: 'transportation.subscriptions.view',
  subscriptionsManage: 'transportation.subscriptions.manage',
  subscriptionsApprove: 'transportation.subscriptions.approve',
  tripsView: 'transportation.trips.view',
  tripsManage: 'transportation.trips.manage',
  movementsRecord: 'transportation.movements.record',
  incidentsView: 'transportation.incidents.view',
  incidentsManage: 'transportation.incidents.manage',
  incidentsReview: 'transportation.incidents.review',
  maintenanceView: 'transportation.maintenance.view',
  maintenanceManage: 'transportation.maintenance.manage',
  reportsView: 'transportation.reports.view',
  reportsExport: 'transportation.reports.export',
  financeManage: 'transportation.finance.manage',
  portalView: 'transportation.portal.view',
} as const;

export const TRANSPORTATION_AUDIT_ACTIONS = {
  settingsConfigured: 'transportation.settings.configured',
  vehicleCreated: 'transportation.vehicle.created',
  vehicleUpdated: 'transportation.vehicle.updated',
  vehicleStatusChanged: 'transportation.vehicle.status_changed',
  vehicleDocumentAdded: 'transportation.vehicle.document_added',
  staffCreated: 'transportation.staff.created',
  staffUpdated: 'transportation.staff.updated',
  staffAssigned: 'transportation.staff.vehicle_assigned',
  routeCreated: 'transportation.route.created',
  routeUpdated: 'transportation.route.updated',
  routeStopsUpdated: 'transportation.route.stops_updated',
  subscriptionCreated: 'transportation.subscription.created',
  subscriptionApproved: 'transportation.subscription.approved',
  subscriptionStatusChanged: 'transportation.subscription.status_changed',
  subscriptionChanged: 'transportation.subscription.changed',
  tripCreated: 'transportation.trip.created',
  tripStatusChanged: 'transportation.trip.status_changed',
  tripMovementRecorded: 'transportation.trip.movement_recorded',
  tripReconciled: 'transportation.trip.reconciled',
  incidentReported: 'transportation.incident.reported',
  incidentUpdated: 'transportation.incident.updated',
  incidentResolved: 'transportation.incident.resolved',
  maintenanceCreated: 'transportation.maintenance.created',
  maintenanceUpdated: 'transportation.maintenance.updated',
  chargeCreated: 'transportation.charge.created',
  chargeInvoiced: 'transportation.charge.invoiced',
  chargeRejected: 'transportation.charge.rejected',
} as const;
