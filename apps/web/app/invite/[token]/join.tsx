'use client';
import { useState, useTransition } from 'react';
import { acceptInvite } from '../../../lib/actions';
export function Join({token}: {token: string}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState('');
  return <><button className="button" disabled={pending} onClick={() => start(async () => {
    const result = await acceptInvite(token);
    if (result) setError(result.error);
  })}>{pending ? 'Joining…' : 'Join project'}</button>{error && <p role="alert">{error}</p>}</>;
}
