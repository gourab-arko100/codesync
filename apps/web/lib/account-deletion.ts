'use server';
import {auth,clerkClient} from '@clerk/nextjs/server';
import {database,finalizeAccountDeletion,PlatformError,prepareAccountDeletion} from '@codesync/db';

export async function deleteOwnAccount(confirmation:unknown){
  if(confirmation!=='DELETE MY ACCOUNT')return {error:'Enter the exact confirmation phrase.'};
  const identity=await auth.protect();
  const firstFactor=Reflect.get(identity.sessionClaims??{},'fva');
  if(!Array.isArray(firstFactor)||typeof firstFactor[0]!=='number'||firstFactor[0]<0||firstFactor[0]>10)
    return {error:'Sign in again and retry within ten minutes.'};
  try{
    await database().transaction(tx=>prepareAccountDeletion(tx,identity.userId));
    const client=await clerkClient();
    try {await client.users.deleteUser(identity.userId);}
    catch(error){if(!(error&&typeof error==='object'&&'status' in error&&error.status===404))throw error;}
    await database().transaction(tx=>finalizeAccountDeletion(tx,identity.userId,new Date()));
    return {ok:true};
  }catch(error){
    if(error instanceof PlatformError)return {error:error.message};
    console.error('Account deletion request failed',error instanceof Error?error.name:'Unknown');
    return {error:'Account deletion is pending or unavailable. Retry here with a recent sign-in, or contact support.'};
  }
}
