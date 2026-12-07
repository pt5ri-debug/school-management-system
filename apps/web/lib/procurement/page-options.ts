import 'server-only';
import type { AuthContext } from '../security/session';
import { getProcurementOptions } from './settings';

export async function getProcurementPageOptions(context: AuthContext) {
  return getProcurementOptions(context);
}
