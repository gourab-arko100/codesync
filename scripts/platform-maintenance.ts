import {del} from '@vercel/blob';
import {loadLocalEnvironment} from './local-env.cjs';
import {database,maintenanceKinds,maintainPlatform,retryStorageCleanup,stageStorageCleanup} from '@codesync/db';

loadLocalEnvironment('maintenance');
async function main(){
  const command=process.argv[2];
  const flags=process.argv.slice(3);
  const kind=command==='storage'?'storage':maintenanceKinds.find(item=>item===command);
  if(!kind||flags.some(flag=>flag!=='--apply')||flags.length>1)throw new Error('Use reminders, retention, replay, integrity, or storage with an optional --apply flag.');
  const dryRun=!flags.includes('--apply')||kind==='integrity';
  const db=database();
  const counts=kind==='storage'
    ?await db.transaction(tx=>stageStorageCleanup(tx,dryRun))
    :await db.transaction(tx=>maintainPlatform(tx,kind,dryRun));
  if(kind==='storage'&&!dryRun&&process.env.BLOB_READ_WRITE_TOKEN){
    for(let index=0;index<20;index++){
      const result=await db.transaction(tx=>retryStorageCleanup(tx,async candidate=>{
        const url=new URL(candidate);
        if(url.protocol!=='https:'||!url.hostname.endsWith('.blob.vercel-storage.com'))throw new Error('Unexpected storage origin');
        await del(candidate,{abortSignal:AbortSignal.timeout(10000)});
      }));
      if(result==='empty')break;
      counts[result]=(counts[result]??0)+1;
    }
  }
  console.log(JSON.stringify({kind,dryRun,counts}));
}
main().then(()=>process.exit(0)).catch(error=>{
  console.error(JSON.stringify({operation:'platform-maintenance',outcome:'failed',error:error instanceof Error?error.name:'Unknown'}));
  process.exit(1);
});
