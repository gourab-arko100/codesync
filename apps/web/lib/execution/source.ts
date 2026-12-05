import {runtimeFor} from './registry';
export const pythonFiles = ['pyodide.js','pyodide.asm.js','pyodide.asm.wasm','python_stdlib.zip','pyodide-lock.json'] as const;
export const sourceLimit = 131072;

export const languageFor=(path:string)=>runtimeFor(path)?.id;

export function resolveRelative(path:string, reference:string) {
  if (!reference || /^[\/]/.test(reference) || /[\\:#?%]/.test(reference)) return;
  const segments = path.split('/').slice(0,-1);
  for (const segment of reference.split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') { if (!segments.length) return; segments.pop(); }
    else segments.push(segment);
  }
  return segments.join('/');
}

export function createPreview(entry:string, sources:Map<string,string>) {
  const template = document.createElement('template');
  template.innerHTML = sources.get(entry) ?? '';
  const css:string[] = [];
  const scripts:string[] = [];
  const warnings:string[] = [];
  for (const node of template.content.querySelectorAll('link,style,script')) {
    const tag = node.localName;
    if (tag === 'style') css.push(node.textContent ?? '');
    if (tag === 'link' && node.getAttribute('rel')?.toLowerCase() === 'stylesheet') {
      const ref = node.getAttribute('href') ?? '';
      const path = resolveRelative(entry,ref);
      if (path && path.endsWith('.css') && sources.has(path)) css.push(sources.get(path) ?? '');
      else warnings.push('Stylesheet unavailable: '+ref.slice(0,120));
    }
    if (tag === 'script') {
      const kind = node.getAttribute('type')?.toLowerCase();
      if (kind && !['text/javascript','application/javascript'].includes(kind)) {
        warnings.push('Only classic JavaScript scripts are supported in preview.');
      } else if (node.hasAttribute('src')) {
        const ref = node.getAttribute('src') ?? '';
        const path = resolveRelative(entry,ref);
        if (path && path.endsWith('.js') && sources.has(path)) scripts.push(sources.get(path) ?? '');
        else warnings.push('Script unavailable: '+ref.slice(0,120));
      } else scripts.push(node.textContent ?? '');
    }
    node.remove();
  }

  const pages:string[]=[];
  for(const link of template.content.querySelectorAll('a[href]')){
    const target=resolveRelative(entry,link.getAttribute('href')??'');
    if(!target||!/\.html$/i.test(target)||!sources.has(target)||pages.length>=60)continue;
    const button=document.createElement('button');
    button.textContent=link.textContent;
    button.dataset.codesyncPage=target;
    link.replaceWith(button);
    pages.push(target);
  }
  const html = template.innerHTML;
  const style = css.join('\n');
  const source = scripts.join('\n;\n');
  if (new TextEncoder().encode(html+style+source).length > 262144) throw new Error('Preview source exceeds 256 KiB.');
  return {html, css:style, source, warnings, pages};
}

export function resolveModule(files:Record<string,string>,from:string,reference:string){
  if(!reference.startsWith('./')&&!reference.startsWith('../'))return;
  const path=resolveRelative(from,reference);
  if(!path)return;
  return [path,...['.ts','.js','.mjs','/index.ts','/index.js'].map(ext=>path+ext)].find(candidate=>Object.hasOwn(files,candidate));
}
