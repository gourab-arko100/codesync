import {database} from '@codesync/db';
import {sql} from 'drizzle-orm';

export const dynamic='force-dynamic';
let cached:{until:number;healthy:Promise<boolean>}|undefined;
export async function GET(){
  if(!cached||cached.until<Date.now()){
    const healthy=Promise.resolve().then(()=>database().execute(sql`select 1`)).then(()=>true,()=>false);
    cached={until:Date.now()+3000,healthy};
  }
  const healthy=await cached.healthy;
  return Response.json({status:healthy?'ok':'unavailable'},{status:healthy?200:503,headers:{'Cache-Control':'no-store'}});
}
