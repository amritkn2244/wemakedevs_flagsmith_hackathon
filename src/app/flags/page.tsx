'use client';

import { useEffect, useState } from 'react';

interface FlagState {
  environment: string;
  environmentKey: string;
  enabled: boolean;
  value: string | null;
  variant: string | null;
  multivariate: Array<{ key: string; allocation: number }>;
  lastUpdated: string;
}

interface FlagComparison {
  featureId: number;
  featureName: string;
  featureKey: string;
  type: string;
  environments: FlagState[];
  hasDrift: boolean;
  driftDetails: string[];
}

export default function FlagsPage() {
  const [flags, setFlags] = useState<FlagComparison[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadFlags() {
      try {
        setLoading(true);
        
        // We'll use the Management API to get flag states across environments
        // Since we can't call the Management API directly from the browser,
        // we'll fetch from a server-side API route
        const response = await fetch('/api/flags');
        if (!response.ok) {
          throw new Error('Failed to fetch flags');
        }
        const data = await response.json();
        setFlags(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unknown error');
      } finally {
        setLoading(false);
      }
    }

    loadFlags();
  }, []);

  if (loading) {
    return (
      <div className="container">
        <h1>Flag State Comparison</h1>
        <p>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
        <h1>Flag State Comparison</h1>
        <p className="error">Error: {error}</p>
      </div>
    );
  }

  return (
    <div className="container">
      <header>
        <h1>🏁 Flag State Across Environments</h1>
        <p>Compare flag configurations across Development and Production environments</p>
        <nav className="nav-links">
          <a href="/results">📊 View Experiment Results (Win Probability & Lift)</a>
          <a href="/">← Back to Home</a>
        </nav>
      </header>

      {flags.map((flag) => (
        <section key={flag.featureId} className={`flag-card ${flag.hasDrift ? 'has-drift' : ''}`}>
          <div className="flag-header">
            <h2>{flag.featureName}</h2>
            <div className="flag-meta">
              <span className="badge">{flag.type}</span>
              <span className="badge">Key: {flag.featureKey}</span>
              <span className="badge">ID: {flag.featureId}</span>
            </div>
          </div>

          {flag.hasDrift && (
            <div className="drift-warning">
              ⚠️ <strong>Drift detected:</strong> {flag.driftDetails.join('; ')}
            </div>
          )}

          <table className="comparison-table">
            <thead>
              <tr>
                <th>Environment</th>
                <th>Enabled</th>
                <th>Value</th>
                <th>Variant</th>
                <th>Multivariate Options</th>
                <th>Last Updated</th>
              </tr>
            </thead>
            <tbody>
              {flag.environments.map((env) => (
                <tr key={env.environment}>
                  <td className="env-name">{env.environment}</td>
                  <td className={env.enabled ? 'enabled' : 'disabled'}>
                    {env.enabled ? '✅ Yes' : '❌ No'}
                  </td>
                  <td className="value">{env.value || '—'}</td>
                  <td className="variant">{env.variant || '—'}</td>
                  <td className="multivariate">
                    {env.multivariate.length > 0 ? (
                      <ul>
                        {env.multivariate.map((mv) => (
                          <li key={mv.key}>{mv.key}: {mv.allocation}%</li>
                        ))}
                      </ul>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="timestamp">{new Date(env.lastUpdated).toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}

      <style jsx>{`
        .container {
          max-width: 1000px;
          margin: 0 auto;
          padding: 2rem;
          font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        header {
          margin-bottom: 2rem;
        }
        header h1 {
          font-size: 2rem;
          color: #1a1a2e;
          margin-bottom: 0.5rem;
        }
        header p {
          color: #666;
          font-size: 1.1rem;
        }
        .nav-links {
          display: flex;
          gap: 1rem;
          margin-top: 1rem;
          flex-wrap: wrap;
        }
        .nav-links a {
          display: inline-block;
          padding: 0.5rem 1rem;
          background: #667eea;
          color: white;
          text-decoration: none;
          border-radius: 6px;
          font-weight: 500;
          font-size: 0.9rem;
          transition: background 0.2s;
        }
        .nav-links a:hover {
          background: #5a6fd6;
        }
        .nav-links a:nth-child(2) {
          background: #9ca3af;
        }
        .nav-links a:nth-child(2):hover {
          background: #7f8c8d;
        }
        .flag-card {
          background: white;
          border-radius: 12px;
          padding: 1.5rem;
          margin-bottom: 1.5rem;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
        }
        .flag-card.has-drift {
          border: 2px solid #f59e0b;
        }
        .flag-header {
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          margin-bottom: 1rem;
          flex-wrap: wrap;
          gap: 1rem;
        }
        .flag-header h2 {
          margin: 0;
          color: #1a1a2e;
        }
        .flag-meta {
          display: flex;
          gap: 0.5rem;
          flex-wrap: wrap;
        }
        .badge {
          padding: 0.25rem 0.75rem;
          background: #e0e7ff;
          color: #3730a3;
          border-radius: 9999px;
          font-size: 0.75rem;
          font-weight: 500;
        }
        .drift-warning {
          background: #fef3c7;
          border: 1px solid #f59e0b;
          border-radius: 8px;
          padding: 0.75rem 1rem;
          margin-bottom: 1rem;
          color: #92400e;
        }
        .comparison-table {
          width: 100%;
          border-collapse: collapse;
        }
        .comparison-table th,
        .comparison-table td {
          padding: 0.75rem 1rem;
          text-align: left;
          border-bottom: 1px solid #e5e7eb;
        }
        .comparison-table th {
          background: #f8fafc;
          font-weight: 600;
          color: #374151;
        }
        .env-name {
          font-weight: 500;
          color: #1a1a2e;
        }
        .enabled {
          color: #10b981;
        }
        .disabled {
          color: #ef4444;
        }
        .value, .variant {
          font-family: monospace;
        }
        .multivariate ul {
          margin: 0;
          padding-left: 1.25rem;
        }
        .multivariate li {
          margin-bottom: 0.25rem;
        }
        .timestamp {
          color: #666;
          font-size: 0.85rem;
        }
        .error {
          color: #dc2626;
          text-align: center;
          padding: 2rem;
        }
      `}</style>
    </div>
  );
}