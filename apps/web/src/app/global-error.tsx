"use client";
export default function Global({ reset }: { reset: () => void }) {
  return (
    <html lang="en">
      <body>
        <h1>STRATOS could not load</h1>
        <button onClick={reset}>Retry</button>
      </body>
    </html>
  );
}
