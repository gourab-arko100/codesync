export {isSensitiveProjectPath as sensitivePath} from '@codesync/shared';
export function redact(value:string){
  const rules=[
    /-----BEGIN [^-\n]*PRIVATE KEY-----[\s\S]*?-----END [^-\n]*PRIVATE KEY-----/gi,
    /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|redis):\/\/[^\s"'<>]+/gi,
    /\b(?:AIza[\w-]{30,}|gh[pousr]_[\w]{18,}|sk[_-](?:live[_-]|test[_-])?[\w-]{16,}|eyJ[\w-]+\.[\w-]+\.[\w-]+)\b/g,
    /\b(?:authorization|bearer)\s*[:=]?\s*bearer\s+[\w.\-+/=]+/gi,
    /\b(?:password|passwd|(?:[a-z][\w-]*[_-])?(?:api[_-]?key|access[_-]?token|secret|auth[_-]?token))\s*[:=]\s*(?:"[^"\n]+"|'[^'\n]+'|[^\s,;]+)(?=\s|[,;]|$)/gi,
  ];
  return rules.reduce((text,rule)=>text.replace(rule,'[REDACTED]'),value);
}
