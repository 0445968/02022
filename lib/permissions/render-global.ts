import 'server-only';
import {cache} from 'react';
import {CAPABILITY_KEYS} from '@/lib/permissions/capabilities';
import {resolveGlobalStaffPermissionsOnServer} from '@/lib/permissions/server';

/** One verified, RLS-scoped global decision set per React server render.
 * Only for page/navigation discovery; no process-wide cache, resource
 * decisions, service key or mutation authorization. Each returned Set
 * is a new filtered copy, so consumers cannot modify the shared result.
 * Calls outside React rendering do not gain a persistent cache. */
const readRenderGlobalGrants=cache(async()=>resolveGlobalStaffPermissionsOnServer(CAPABILITY_KEYS));
export async function resolveRenderGlobalStaffPermissions(keys:readonly string[]):Promise<Set<string>>{
 const grants=await readRenderGlobalGrants();
 return new Set(keys.filter(key=>key!=='reader.personal'&&grants.has(key)));
}
