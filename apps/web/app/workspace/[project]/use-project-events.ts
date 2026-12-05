'use client';
import { useAuth } from '@clerk/nextjs';
import { useRouter } from 'next/navigation';
import { useEffect, useEffectEvent, useState } from 'react';

export function useProjectEvents(project: string,onRefresh?:()=>void,enabled=true) {
  const [peers,setPeers]=useState<{file:string;name:string}[]>([]);
  const {getToken} = useAuth();
  const router = useRouter();
  const refresh=useEffectEvent(()=>{if(onRefresh)onRefresh();else router.refresh();});
  useEffect(() => {
    const endpoint = process.env.NEXT_PUBLIC_WS_URL;
    if (!endpoint||!enabled) return;
    const url = new URL('/events', endpoint);
    let stopped = false;
    let socket: WebSocket | undefined;
    let retry: ReturnType<typeof setTimeout> | undefined;
    let delay = 1000;
    function connect() {
      if (stopped) return;
      const connection = new WebSocket(url);
      socket = connection;
      connection.onopen = async () => {
        try {
          const token = await getToken();
          if (token && connection.readyState === WebSocket.OPEN) connection.send(JSON.stringify({project, token}));
        } catch { connection.close(); }
      };
      connection.onmessage = event => {
        if (event.data === 'refresh') { delay = 1000; refresh(); return; }
        try { const value=JSON.parse(event.data);if(value.type==='presence'&&Array.isArray(value.peers))setPeers(value.peers); }catch{}
      };
      connection.onclose = () => {
        if (stopped) return;
        setPeers([]);
        retry = setTimeout(connect, delay);
        delay = Math.min(delay * 2, 15000);
      };
    }
    connect();
    return () => { stopped = true; clearTimeout(retry); socket?.close(); };
  }, [getToken, project, enabled]);
  return peers;
}
