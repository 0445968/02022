import 'server-only';
import type {SupabaseClient} from '@supabase/supabase-js';
import {createClient} from '@/lib/db/supabase-server';
import {isDevAuthBypass} from '@/lib/db/supabase-data';
import {DraftHttpError} from '@/lib/permissions/assigned-draft-http';
import {parseTranslationBudget,parseBudgetCaps,type BudgetCapCommand} from '@/lib/permissions/translation-budget-contract';
export function translationUsageEnabled(){return !isDevAuthBypass()&&process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_TRANSLATION_USAGE_ENABLED==='true';}
export async function readTranslationBudget(){
 if(!translationUsageEnabled())return null;
 try{
  const db=createClient() as unknown as SupabaseClient;
  const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user||user.is_anonymous||!user.email_confirmed_at)return null;
  const {data,error}=await db.rpc('staff_read_translation_budget');if(error)return null;
  return parseTranslationBudget(data);
 }catch{return null;}
}

export function translationBudgetControlsEnabled(){return !isDevAuthBypass()&&process.env.CT_STAFF_ACCESS_V2_ENABLED==='true'&&process.env.CT_TRANSLATION_BUDGET_CONTROLS_ENABLED==='true';}
async function capsClient(){if(!translationBudgetControlsEnabled())throw new DraftHttpError(404);const db=createClient() as unknown as SupabaseClient;const {data:{user},error}=await db.auth.getUser();if(error||!user||user.is_anonymous||!user.email_confirmed_at)throw new DraftHttpError(403);return db;}
function failCaps(code:string|undefined):never{throw new DraftHttpError(code==='42501'?403:code==='40001'?409:code==='22023'?422:503);}
export async function readBudgetCaps(){const db=await capsClient();const {data,error}=await db.rpc('staff_read_translation_budget_caps');if(error)failCaps(error.code);return parseBudgetCaps(data);}
export async function saveBudgetCaps(c:BudgetCapCommand){const db=await capsClient();const {data,error}=await db.rpc('staff_save_translation_budget_caps',{p_expected:c.expectedRevision,p_monthly:c.monthlyLimit,p_daily:c.dailyActorLimit,p_request:c.requestLimit,p_reason:c.reason});if(error)failCaps(error.code);const caps=parseBudgetCaps(data);if(caps.revision!==c.expectedRevision+1||caps.monthlyLimit!==c.monthlyLimit||caps.dailyActorLimit!==c.dailyActorLimit||caps.requestLimit!==c.requestLimit)throw new DraftHttpError(503);return caps;}

// Optional staged read model. A missing RPC is unavailable, never invented history.
export async function readTranslationDailyUsage(){
 if(!translationUsageEnabled())return null;
 try{const db=createClient() as unknown as SupabaseClient;const {data:{user},error:authError}=await db.auth.getUser();if(authError||!user||user.is_anonymous||!user.email_confirmed_at)return null;
 const {data,error}=await db.rpc('staff_read_translation_daily_usage');if(error)return null;const {parseDailyUsage}=await import('@/lib/permissions/dashboard-history-contract');return parseDailyUsage(data);
 }catch{return null;}
}

// Optional staged history projection. Existing owner-only 14-day endpoint is the safe fallback.
export async function readTranslationDashboardHistory(){
 if(!translationUsageEnabled())return null;
 try{
  const db=createClient() as unknown as SupabaseClient;
  const {data:{user},error:authError}=await db.auth.getUser();
  if(authError||!user||user.is_anonymous||!user.email_confirmed_at)return null;
  const {data,error}=await db.rpc('staff_read_translation_dashboard_history');
  if(!error){const {parseDailyUsage}=await import('@/lib/permissions/dashboard-history-contract');const parsed=parseDailyUsage(data,124);if(parsed)return parsed;}
 }catch{}
 return readTranslationDailyUsage();
}
