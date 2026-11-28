/** Server-side fixed query adapter, shared with disposable integration tests.
 * Connection identity and privilege checks run inside the very same transaction.
 */
import type postgres from 'postgres';
import {checkedWorkerParameters,WORKER_IDENTITY_SQL} from './translation-worker-connection.ts';
export function createWorkerQuery(db:ReturnType<typeof postgres>){
 return async(statement:string,parameters:readonly unknown[])=>{
  const args=checkedWorkerParameters(statement,parameters);
  return db.begin(async tx=>{
   await tx`set local statement_timeout='5s'`;
   await tx`set local lock_timeout='3s'`;
   const identity=await tx.unsafe(WORKER_IDENTITY_SQL);
   if(identity.length!==1||identity[0].allowed!==true)throw Error('Translation connection unavailable');
   const rows=await tx.unsafe(statement,args);
   if(rows.length!==1||!Object.hasOwn(rows[0],'result'))throw Error('Translation query unavailable');
   return rows[0].result as unknown;
  });
 };
}
