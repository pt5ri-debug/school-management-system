import { z } from 'zod';
import { iso4217CurrencyCodeSchema, uuidSchema } from '@sms/validation';
import {
  TRANSPORTATION_BILLING_CYCLES,
  TRANSPORTATION_INCIDENT_SEVERITIES,
  TRANSPORTATION_INCIDENT_STATUSES,
  TRANSPORTATION_INCIDENT_TYPES,
  TRANSPORTATION_MAINTENANCE_STATUSES,
  TRANSPORTATION_MAINTENANCE_TYPES,
  TRANSPORTATION_MOVEMENT_EVENTS,
  TRANSPORTATION_REPORT_TYPES,
  TRANSPORTATION_ROUTE_DIRECTIONS,
  TRANSPORTATION_ROUTE_STATUSES,
  TRANSPORTATION_SERVICE_PERIODS,
  TRANSPORTATION_STAFF_STATUSES,
  TRANSPORTATION_STAFF_TYPES,
  TRANSPORTATION_VEHICLE_STATUSES,
} from './constants';

const optionalText = z.string().trim().max(4000).nullable().optional();
const codeSchema = z
  .string()
  .trim()
  .min(2)
  .max(40)
  .regex(/^[A-Z0-9_-]+$/, 'Code must use uppercase letters, numbers, dashes, or underscores');
const timeSchema = z
  .string()
  .trim()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must use HH:MM in 24-hour format');
const dateSchema = z.coerce.date();
const moneyMinorSchema = z.number().int().min(0).max(9_000_000_000_000);
const positiveMoneyMinorSchema = z.number().int().min(1).max(9_000_000_000_000);

export const transportationSettingsSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    isEnabled: z.boolean(),
    serviceDays: z.string().trim().max(40),
    morningEnabled: z.boolean(),
    afternoonEnabled: z.boolean(),
    morningStart: timeSchema.nullable().optional(),
    morningEnd: timeSchema.nullable().optional(),
    afternoonStart: timeSchema.nullable().optional(),
    afternoonEnd: timeSchema.nullable().optional(),
    maxPassengersPerVehicle: z.number().int().min(1).max(200).nullable().optional(),
    allowStudentSubscriptions: z.boolean(),
    requireActiveEnrollment: z.boolean(),
    requireApproval: z.boolean(),
    allowRouteChanges: z.boolean(),
    allowAuthorizedExceptions: z.boolean(),
    cancellationNoticeDays: z.number().int().min(0).max(365),
    suspensionMaxDays: z.number().int().min(0).max(365).nullable().optional(),
    requireTripReconciliation: z.boolean(),
    chargeCurrencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const vehicleSchema = z
  .object({
    branchId: uuidSchema,
    vehicleNumber: z.string().trim().min(1).max(40),
    registrationPlate: z.string().trim().min(1).max(40),
    vehicleType: z.string().trim().min(1).max(80),
    manufacturer: optionalText,
    model: optionalText,
    modelYear: z.number().int().min(1950).max(2200).nullable().optional(),
    passengerCapacity: z.number().int().min(1).max(200),
    status: z.enum(TRANSPORTATION_VEHICLE_STATUSES).optional(),
    registrationExpiry: dateSchema.nullable().optional(),
    insuranceExpiry: dateSchema.nullable().optional(),
    inspectionExpiry: dateSchema.nullable().optional(),
    maintenanceNotes: optionalText,
    notes: optionalText,
  })
  .strict();

export const vehicleUpdateSchema = vehicleSchema.partial().extend({ id: uuidSchema });

export const vehicleStatusSchema = z
  .object({
    status: z.enum(TRANSPORTATION_VEHICLE_STATUSES),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const vehicleDocumentSchema = z
  .object({
    attachmentId: uuidSchema,
    documentType: z.string().trim().min(2).max(80),
    expiresAt: dateSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

const staffBaseSchema = z
  .object({
    branchId: uuidSchema,
    userId: uuidSchema,
    staffType: z.enum(TRANSPORTATION_STAFF_TYPES),
    employeeReference: optionalText,
    licenseNumber: optionalText,
    licenseClass: optionalText,
    licenseExpiry: dateSchema.nullable().optional(),
    contactPhone: optionalText,
    status: z.enum(TRANSPORTATION_STAFF_STATUSES).optional(),
    notes: optionalText,
  })
  .strict();

export const staffSchema = staffBaseSchema.superRefine((value, ctx) => {
  if (value.staffType === 'DRIVER' && !value.licenseNumber) {
    ctx.addIssue({
      code: 'custom',
      message: 'Driver license number is required',
      path: ['licenseNumber'],
    });
  }
  if (value.staffType === 'DRIVER' && !value.licenseExpiry) {
    ctx.addIssue({
      code: 'custom',
      message: 'Driver license expiry is required',
      path: ['licenseExpiry'],
    });
  }
});

export const staffUpdateSchema = staffBaseSchema.partial().extend({ id: uuidSchema });

export const staffVehicleAssignmentSchema = z
  .object({
    staffId: uuidSchema,
    vehicleId: uuidSchema,
    assignedFrom: dateSchema,
    assignedTo: dateSchema.nullable().optional(),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const routeSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    code: codeSchema,
    nameEn: z.string().trim().min(2).max(160),
    nameAr: z.string().trim().min(2).max(160),
    direction: z.enum(TRANSPORTATION_ROUTE_DIRECTIONS),
    operatingDays: z.string().trim().max(40),
    status: z.enum(TRANSPORTATION_ROUTE_STATUSES).optional(),
    defaultVehicleId: uuidSchema.nullable().optional(),
    defaultDriverId: uuidSchema.nullable().optional(),
    defaultSupervisorId: uuidSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const routeUpdateSchema = routeSchema.partial().extend({ id: uuidSchema });

export const stopSchema = z
  .object({
    routeId: uuidSchema,
    sequence: z.number().int().min(1).max(200),
    nameEn: z.string().trim().min(1).max(160),
    nameAr: z.string().trim().min(1).max(160),
    addressEn: optionalText,
    addressAr: optionalText,
    expectedTime: timeSchema,
    latitude: z.string().trim().max(40).nullable().optional(),
    longitude: z.string().trim().max(40).nullable().optional(),
    isActive: z.boolean().optional(),
    notes: optionalText,
  })
  .strict();

export const stopsReplaceSchema = z
  .object({
    routeId: uuidSchema,
    stops: z.array(stopSchema.omit({ routeId: true })).max(200),
  })
  .strict();

export const subscriptionSchema = z
  .object({
    branchId: uuidSchema,
    studentId: uuidSchema,
    academicYearId: uuidSchema,
    routeId: uuidSchema,
    pickupStopId: uuidSchema,
    dropoffStopId: uuidSchema,
    servicePeriod: z.enum(TRANSPORTATION_SERVICE_PERIODS),
    startDate: dateSchema,
    endDate: dateSchema,
    exceptionReason: z.string().trim().max(2000).nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const subscriptionActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'SUSPEND', 'RESUME', 'CANCEL', 'CHANGE_ROUTE']),
    reason: z.string().trim().min(3).max(2000),
    routeId: uuidSchema.optional(),
    pickupStopId: uuidSchema.optional(),
    dropoffStopId: uuidSchema.optional(),
    endDate: dateSchema.optional(),
  })
  .strict();

export const tripSchema = z
  .object({
    routeId: uuidSchema,
    serviceDate: dateSchema,
    servicePeriod: z.enum(['MORNING', 'AFTERNOON']),
    vehicleId: uuidSchema.optional(),
    driverId: uuidSchema.nullable().optional(),
    supervisorId: uuidSchema.nullable().optional(),
    scheduledStart: dateSchema.optional(),
    scheduledEnd: dateSchema.optional(),
    notes: optionalText,
  })
  .strict();

export const tripActionSchema = z
  .object({
    action: z.enum(['READY', 'START', 'COMPLETE', 'CANCEL', 'INTERRUPT']),
    reason: z.string().trim().max(2000).optional(),
    occurredAt: dateSchema.optional(),
  })
  .strict();

export const movementSchema = z
  .object({
    tripStudentId: uuidSchema,
    eventType: z.enum(TRANSPORTATION_MOVEMENT_EVENTS),
    eventAt: dateSchema.optional(),
    stopId: uuidSchema.nullable().optional(),
    notes: z.string().trim().max(2000).nullable().optional(),
    version: z.number().int().min(1).optional(),
  })
  .strict();

export const incidentSchema = z
  .object({
    branchId: uuidSchema,
    tripId: uuidSchema.nullable().optional(),
    studentId: uuidSchema.nullable().optional(),
    subscriptionId: uuidSchema.nullable().optional(),
    type: z.enum(TRANSPORTATION_INCIDENT_TYPES),
    severity: z.enum(TRANSPORTATION_INCIDENT_SEVERITIES),
    occurredAt: dateSchema,
    description: z.string().trim().min(3).max(4000),
    actionTaken: optionalText,
    notes: optionalText,
  })
  .strict();

export const incidentUpdateSchema = z
  .object({
    action: z.enum(['UPDATE', 'ESCALATE', 'REVIEW', 'RESOLVE', 'CLOSE']),
    severity: z.enum(TRANSPORTATION_INCIDENT_SEVERITIES).optional(),
    description: z.string().trim().min(3).max(4000).optional(),
    actionTaken: optionalText,
    status: z.enum(TRANSPORTATION_INCIDENT_STATUSES).optional(),
    resolution: z.string().trim().max(4000).nullable().optional(),
    reason: z.string().trim().min(3).max(2000),
  })
  .strict();

export const maintenanceSchema = z
  .object({
    branchId: uuidSchema,
    vehicleId: uuidSchema,
    maintenanceType: z.enum(TRANSPORTATION_MAINTENANCE_TYPES),
    status: z.enum(TRANSPORTATION_MAINTENANCE_STATUSES).optional(),
    maintenanceDate: dateSchema,
    mileage: z.number().int().min(0).max(10_000_000).nullable().optional(),
    costMinor: moneyMinorSchema.nullable().optional(),
    currencyCode: iso4217CurrencyCodeSchema.nullable().optional(),
    serviceProvider: optionalText,
    nextMaintenanceDate: dateSchema.nullable().optional(),
    unavailableFrom: dateSchema.nullable().optional(),
    unavailableTo: dateSchema.nullable().optional(),
    notes: optionalText,
  })
  .strict();

export const maintenanceUpdateSchema = maintenanceSchema.partial().extend({ id: uuidSchema });

export const feeRuleSchema = z
  .object({
    branchId: uuidSchema,
    academicYearId: uuidSchema,
    routeId: uuidSchema.nullable().optional(),
    servicePeriod: z.enum(TRANSPORTATION_SERVICE_PERIODS),
    billingCycle: z.enum(TRANSPORTATION_BILLING_CYCLES),
    amountMinor: positiveMoneyMinorSchema,
    currencyCode: iso4217CurrencyCodeSchema,
    descriptionEn: optionalText,
    descriptionAr: optionalText,
    isActive: z.boolean().optional(),
    effectiveFrom: dateSchema.nullable().optional(),
    effectiveTo: dateSchema.nullable().optional(),
  })
  .strict();

export const chargeSchema = z
  .object({
    subscriptionId: uuidSchema,
    periodKey: z.string().trim().min(1).max(40),
    billingCycle: z.enum(TRANSPORTATION_BILLING_CYCLES),
  })
  .strict();

export const chargeActionSchema = z
  .object({
    action: z.enum(['APPROVE', 'REJECT']),
    reason: z.string().trim().max(2000).optional(),
  })
  .strict();

export const reportQuerySchema = z
  .object({
    report: z.enum(TRANSPORTATION_REPORT_TYPES),
    branchId: uuidSchema.optional(),
    academicYearId: uuidSchema.optional(),
    routeId: uuidSchema.optional(),
    vehicleId: uuidSchema.optional(),
    driverId: uuidSchema.optional(),
    supervisorId: uuidSchema.optional(),
    studentId: uuidSchema.optional(),
    tripId: uuidSchema.optional(),
    status: z.string().trim().max(40).optional(),
    from: z.string().trim().max(20).optional(),
    to: z.string().trim().max(20).optional(),
    page: z.coerce.number().int().min(1).optional(),
    pageSize: z.coerce.number().int().min(1).max(100).optional(),
  })
  .strict();
