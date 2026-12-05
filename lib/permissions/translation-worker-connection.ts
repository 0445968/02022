/** Strict production connection policy. No default database or local bypass.
 * Session login is separately provisioned, never the database owner/service role.
 */
import {translationWorkerStatements} from './translation-worker-contract.ts';
const login='ct_translation_worker_login';
export function parseWorkerConnection(raw:unknown,project:unknown,certificate:unknown){
 if(typeof raw!=='string'||typeof project!=='string'||typeof certificate!=='string'||certificate.length>20000||!certificate.includes('-----BEGIN CERTIFICATE-----')||!certificate.includes('-----END CERTIFICATE-----'))throw Error('Translation connection unavailable');
 const u=new URL(raw),p=new URL(project),match=/^([a-z0-9]{20})\.supabase\.co$/.exec(p.hostname);
 if(p.protocol!=='https:'||p.port||p.username||p.password||p.pathname!=='/'||p.search||p.hash||!match||!['postgres:','postgresql:'].includes(u.protocol)||u.pathname!=='/postgres'||u.search||u.hash||!u.password)throw Error('Translation connection unavailable');
 const ref=match[1],user=decodeURIComponent(u.username),password=decodeURIComponent(u.password);
 const direct=u.hostname==='db.'+ref+'.supabase.co'&&u.port==='5432'&&user===login;
 const pool=/^aws-[0-9]+-[a-z0-9-]+\.pooler\.supabase\.com$/.test(u.hostname)&&['5432','6543'].includes(u.port)&&user===login+'.'+ref;
 if((!direct&&!pool)||password.length<24||password.length>256)throw Error('Translation connection unavailable');
 return {host:u.hostname,port:Number(u.port),database:'postgres',user,password,ssl:{ca:certificate,rejectUnauthorized:true,servername:u.hostname}};
}
export function checkedWorkerParameters(statement:string,parameters:readonly unknown[]):(string|number)[]{
 const index=translationWorkerStatements.indexOf(statement);
 if(index<0||parameters.length!==[4,3,7,4][index]||parameters.some(v=>typeof v!=='string'&&(!Number.isSafeInteger(v)||typeof v!=='number')))throw Error('Translation query unavailable');
 return parameters.map(v=>v as string|number);
}
/** Identity is verified inside the same transaction as the requested SQL. */
export const WORKER_IDENTITY_SQL="select (session_user='ct_translation_worker_login' and current_user='ct_translation_worker_login' and pg_has_role(current_user,'ct_translation_worker','USAGE') and exists(select 1 from pg_roles where rolname=current_user and not rolsuper and not rolcreaterole and not rolcreatedb and not rolreplication and not rolbypassrls and rolcanlogin) and not exists(select 1 from pg_auth_members m join pg_roles r on r.oid=m.roleid where m.member=(select oid from pg_roles where rolname=current_user) and (r.rolname<>'ct_translation_worker' or m.admin_option))) as allowed";
