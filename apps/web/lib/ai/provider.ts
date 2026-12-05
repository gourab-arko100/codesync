import {GoogleGenAI} from '@google/genai';
import {PlatformError} from '@codesync/db';

const bound=(name:string,fallback:number,min:number,max:number)=>{
  const value=Number(process.env[name]);
  return Number.isInteger(value)&&value>=min&&value<=max?value:fallback;
};
export function aiConfig(){
  return {
    enabled:process.env.AI_ENABLED==='true',configured:Boolean(process.env.GEMINI_API_KEY?.trim()&&process.env.GEMINI_MODEL?.trim()),
    daily:bound('AI_DAILY_REQUEST_LIMIT',12,1,200),monthly:bound('AI_MONTHLY_REQUEST_LIMIT',100,1,2000),
    globalDaily:bound('AI_GLOBAL_DAILY_REQUEST_LIMIT',100,1,2000),context:bound('AI_MAX_CONTEXT_CHARACTERS',16000,2000,60000),
    output:bound('AI_MAX_OUTPUT_TOKENS',1800,128,8192),
  };
}

export type ProviderChunk={text?:string;inputTokens?:number;outputTokens?:number};
export type ProviderRequest={system:string;content:string;signal:AbortSignal;schema?:Record<string,unknown>;output:number};
export type Provider=(request:ProviderRequest)=>AsyncIterable<ProviderChunk>;
export function geminiFailure(error:unknown){
  if(error instanceof PlatformError)return error;
  const status=typeof error==='object'&&error&&'status' in error?Number(error.status):0;
  if(status===429)return new PlatformError('Gemini quota is exhausted. Try again after the provider resets it.',429);
  if(status===401||status===403||status===404)return new PlatformError('The configured Gemini model or credential is unavailable.',503);
  if(status===503||status===500)return new PlatformError('Gemini is temporarily unavailable. You can retry.',503);
  return new PlatformError('Gemini could not complete this request.',502);
}
export const gemini:Provider=async function* (request){
  const settings=aiConfig();
  if(!settings.enabled||!settings.configured)throw new PlatformError('Gemini is disabled or unconfigured on this CodeSync deployment.',503);
  const client=new GoogleGenAI({apiKey:process.env.GEMINI_API_KEY,vertexai:false,httpOptions:{retryOptions:{attempts:1}}});
  try{
    const stream=await client.models.generateContentStream({
      model:process.env.GEMINI_MODEL!.trim(),contents:[{role:'user',parts:[{text:request.content}]}],
      config:{systemInstruction:request.system,maxOutputTokens:request.output,abortSignal:request.signal,
        ...(request.schema?{responseMimeType:'application/json',responseJsonSchema:request.schema}:{})},
    });
    for await(const chunk of stream){
      const text=chunk.candidates?.[0]?.content?.parts?.filter(part=>!part.thought).map(part=>part.text??'').join('');
      yield {text,inputTokens:chunk.usageMetadata?.promptTokenCount,outputTokens:chunk.usageMetadata?.candidatesTokenCount};
    }
  }catch(error){
    if(request.signal.aborted)throw new PlatformError('Generation was stopped or timed out.',408);
    throw geminiFailure(error);
  }
};
