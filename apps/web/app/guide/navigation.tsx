'use client';

import {createContext,useContext,useEffect,useState,type MouseEvent,type ReactNode} from 'react';
import {ChevronDown} from 'lucide-react';

const sections = [
  ['overview','Overview'],['features','Features'],['how-it-works','How it works'],['who-its-for','Who it’s for'],
  ['docs','Docs'],['languages','Supported languages'],['security','Security and privacy'],['faq','FAQ'],
] as const;
const headerSections = sections.filter(([id])=>id==='features'||id==='how-it-works'||id==='docs');
const CurrentSection=createContext<string>('overview');

export function GuideNavigationState({children}:{children:ReactNode}){
  const [active,setActive]=useState<string>('overview');
  useEffect(()=>{
    let frame=0;
    const header=document.querySelector<HTMLElement>('.guide-shell .site-header');
    const root=document.querySelector<HTMLElement>('.guide-shell');
    const targets=sections.flatMap(([id])=>{const target=document.getElementById(id);return target?[target]:[];});
    const measure=()=>{
      frame=0;
      const height=header?.offsetHeight??72;
      const edge=height+60;
      let current='overview';
      for(const item of targets){
        if(item.getBoundingClientRect().top>edge)break;
        current=item.id;
      }
      setActive(current);
    };
    const update=()=>{if(!frame)frame=requestAnimationFrame(measure);};
    const resize=new ResizeObserver(()=>{
      if(header&&root)root.style.setProperty('--guide-header',header.offsetHeight+'px');
      update();
    });
    if(header)resize.observe(header);
    window.addEventListener('scroll',update,{passive:true});
    window.addEventListener('hashchange',update);
    window.addEventListener('resize',update);
    update();
    return ()=>{
      resize.disconnect();
      window.removeEventListener('scroll',update);
      window.removeEventListener('hashchange',update);
      window.removeEventListener('resize',update);
      cancelAnimationFrame(frame);
    };
  },[]);
  return <CurrentSection.Provider value={active}>{children}</CurrentSection.Provider>;
}

export function GuideAnchor({id,children,className,current}:{id:string;children:ReactNode;className?:string;current?:boolean}){
  function focus(event:MouseEvent<HTMLAnchorElement>){
    if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const menu=event.currentTarget.closest<HTMLDetailsElement>('.guide-mobile-nav');
    if(menu)menu.open=false;
    document.getElementById(id)?.focus({preventScroll:true});
  }
  return <a href={'#'+id} className={className} onClick={focus} aria-current={current?'location':undefined}>{children}</a>;
}

export function GuideNavigation({variant}:{variant:'header'|'desktop'|'mobile'}){
  const active=useContext(CurrentSection);
  const links=(variant==='header'?headerSections:sections).map(([id,label])=>
    <GuideAnchor key={id} id={id} current={active===id}>{label}</GuideAnchor>);
  if(variant==='header')return <nav aria-label="Main navigation">{links}</nav>;
  if(variant==='mobile')return <details className="guide-mobile-nav">
    <summary>On this page <ChevronDown size={17} aria-hidden="true"/></summary>
    <nav aria-label="Mobile guide sections">{links}</nav>
  </details>;
  return <aside className="guide-toc"><p>On this page</p><nav aria-label="Guide sections">{links}</nav></aside>;
}
