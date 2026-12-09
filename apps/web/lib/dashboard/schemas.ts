import { z } from 'zod';
import { uuidSchema } from '@sms/validation';
import { DASHBOARD_WIDGET_KEYS } from './constants';

export const dashboardPreferencesSchema = z.object({
  widgets: z.array(z.enum(DASHBOARD_WIDGET_KEYS)).max(DASHBOARD_WIDGET_KEYS.length).default([]),
  order: z.array(z.enum(DASHBOARD_WIDGET_KEYS)).max(DASHBOARD_WIDGET_KEYS.length).default([]),
  defaultBranchId: uuidSchema.nullable().optional(),
});

export type DashboardPreferencesInput = z.infer<typeof dashboardPreferencesSchema>;
