import {sql} from 'drizzle-orm';
import type {Transaction} from './index.ts';

export async function allowDiscovery(tx:Transaction,actor:string,now=new Date()){
  const bucket=new Date(Math.floor(now.getTime()/60000)*60000);
  const result=await tx.execute<{used:number}>(sql`
    insert into rate_limit_windows(actor,operation,bucket,used) values(${actor},'chat-discovery',${bucket},1)
    on conflict(actor,operation) do update set bucket=excluded.bucket,
      used=case when rate_limit_windows.bucket<excluded.bucket then 1 else rate_limit_windows.used+1 end
    where rate_limit_windows.bucket<excluded.bucket or (rate_limit_windows.bucket=excluded.bucket and rate_limit_windows.used<24)
    returning used`);
  return result.rows.length===1;
}
