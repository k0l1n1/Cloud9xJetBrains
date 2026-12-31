"use client";
import Link from "next/link";
export default function ErrorBoundary({ reset }: { reset: () => void }) {
  return (
    <main role="alert">
      Unable to render this view. <button onClick={reset}>Retry</button>
      <Link href="/dashboard">Dashboard</Link>
    </main>
  );
}
