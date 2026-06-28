'use client';

// Phase 0 placeholder: a functional stack-health check that proves the web app
// reaches the API through the generated, typed client. Real product UI is built
// with the ui-ux-pro-max skill starting in Phase 1.

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

type Health = { status: string; db: 'up' | 'down'; timestamp: string };

export default function HomePage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .GET('/health')
      .then(({ data, error: apiError }) => {
        if (apiError || !data) {
          setError('API did not respond');
          return;
        }
        setHealth(data as Health);
      })
      .catch(() => setError('API unreachable'));
  }, []);

  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: '3rem', maxWidth: 640 }}>
      <h1>Goodspeed Knowledge Base</h1>
      <p>Phase 0: monorepo, Docker, and database are wired end to end.</p>
      <h2>Stack health</h2>
      {error && <p style={{ color: 'crimson' }}>{error}</p>}
      {!error && !health && <p>Checking…</p>}
      {health && (
        <ul>
          <li>API: {health.status}</li>
          <li>Database: {health.db}</li>
          <li>Checked at: {health.timestamp}</li>
        </ul>
      )}
    </main>
  );
}
