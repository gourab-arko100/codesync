import Link from 'next/link';
import {DeletionForm} from './deletion-form';
export default function Page(){
  return <main className="dashboard overview"><Link href="/settings">Account settings</Link><h1>Delete your account</h1>
    <p>This permanently closes your sign-in and removes your profile and personal preferences. Retained shared records display a deleted account label.</p>
    <p>Transfer shared project ownership first. Remove any individually owned projects before proceeding. Sign in again if your authentication is older than ten minutes.</p>
    <DeletionForm/></main>;
}
