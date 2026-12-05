'use client';
export default function ErrorPage({reset}: {reset: () => void}) {
  return <main className="readable"><h1>Could not open the workspace</h1><button className="button" onClick={reset}>Try again</button></main>;
}
