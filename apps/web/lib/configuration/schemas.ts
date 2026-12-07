import { z } from 'zod';
import { iso4217CurrencyCodeSchema } from '@sms/validation';

export const ROUNDING_MODES = ['half_up', 'half_even', 'down', 'up'] as const;
export type RoundingMode = (typeof ROUNDING_MODES)[number];

const currencyEntrySchema = z
  .object({
    code: iso4217CurrencyCodeSchema,
    isEnabled: z.boolean(),
    precisionOverride: z.number().int().min(0).max(4).nullable().optional(),
  })
  .strict();

export const updateCurrencySettingsSchema = z
  .object({
    baseCurrencyCode: iso4217CurrencyCodeSchema,
    currencyPrecision: z.number().int().min(0).max(4),
    roundingMode: z.enum(ROUNDING_MODES),
    currencies: z.array(currencyEntrySchema).min(1).max(100),
  })
  .strict()
  .superRefine((value, ctx) => {
    const codes = value.currencies.map((currency) => currency.code);
    if (new Set(codes).size !== codes.length) {
      ctx.addIssue({
        code: 'custom',
        message: 'Currency codes must be unique',
        path: ['currencies'],
      });
    }
    const base = value.currencies.find((currency) => currency.code === value.baseCurrencyCode);
    if (!base) {
      ctx.addIssue({
        code: 'custom',
        message: 'The base currency must be included in the currency list',
        path: ['baseCurrencyCode'],
      });
    } else if (!base.isEnabled) {
      ctx.addIssue({
        code: 'custom',
        message: 'The base currency cannot be disabled',
        path: ['baseCurrencyCode'],
      });
    }
  });
