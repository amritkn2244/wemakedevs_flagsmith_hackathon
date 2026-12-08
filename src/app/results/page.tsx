'use client';

import { useEffect, useState, useCallback } from 'react';

interface VariantData {
  variant: string;
  exposures: number;
  conversions: number;
  conversionRate: number;
}

interface ResultsData {
  control: VariantData;
  treatment: VariantData;
  chanceTreatmentBeatsControl: number;
  expectedRelativeLift: number;
  relativeLiftCI: [number, number];
  source: 'flagsmith' | 'computed-by-this-kit';
  asOf: string;
}

export default function ResultsPage() {
  const [data, setData] = useState<ResultsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefresh, setLastRefresh] = useState<Date | null>(null);

  const loadResults = useCallback(async (force = false) => {
    try {
      setLoading(true);
      const response = await fetch(`/api/results${force ? '?force=1' : ''}`, { cache: 'no-store' });
      if (!response.ok) {
        throw new Error('Failed to fetch results');
      }
      const result = await response.json();
      setData(result);
      setError(null);
      if (force) {
        setLastRefresh(new Date());
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unknown error');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadResults();
  }, [loadResults]);

  if (loading && !data) {
    return (
      <div className="container">
        <h1>Experiment Results</h1>
        <p>Loading...</p>
      </div>
    );
  }

  if (error) {
    return (
      <div className="container">
        <h1>Experiment Results</h1>
        <p className="error">Error: {error}</p>
        <button className="btn-primary" onClick={() => { setRefreshing(true); loadResults(true); }}>
          Try Again
        </button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="container">
        <h1>Experiment Results</h1>
        <p>No data available</p>
      </div>
    );
  }

  const { control, treatment, chanceTreatmentBeatsControl, expectedRelativeLift, relativeLiftCI, source, asOf } = data;

  const formatPercent = (value: number) => (value * 100).toFixed(2);
  const formatLift = (value: number) => (value * 100).toFixed(1);

  const winProbabilityPercent = (chanceTreatmentBeatsControl * 100).toFixed(1);

  return (
    <div className="container">
      <header>
        <h1>📊 Experiment Results</h1>
        <p>CTA Button Experiment - Win Probability & Lift Analysis</p>
      </header>

      <div className="source-badge">
        <span className={`source-label ${source === 'flagsmith' ? 'source-flagsmith' : 'source-computed'}`}>
          {source === 'flagsmith' 
            ? '📈 Source: Flagsmith (built-in inference)' 
            : '🧮 Source: Computed by this kit (Bayesian Beta-Binomial)'}
        </span>
        <span className="as-of">As of: {new Date(asOf).toLocaleString()}</span>
      </div>

      <div className="refresh-section">
        <button 
          className="btn-secondary" 
          onClick={() => { setRefreshing(true); loadResults(true); }}
          disabled={refreshing}
        >
          {refreshing ? 'Refreshing…' : 'Manual Refresh'}
        </button>
        {lastRefresh && (
          <span className="last-refresh">Last manual refresh: {lastRefresh.toLocaleTimeString()}</span>
        )}
        <p className="refresh-hint">Flagsmith results refresh is rate-limited (once per 5 min). Manual refreshes are queued.</p>
      </div>

      <section className="results-table-section">
        <h2>Variant Performance</h2>
        <table className="results-table">
          <thead>
            <tr>
              <th>Variant</th>
              <th>Exposures</th>
              <th>Conversions</th>
              <th>Conversion Rate</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="variant-name control">Control (Sign Up)</td>
              <td className="number">{control.exposures.toLocaleString()}</td>
              <td className="number">{control.conversions.toLocaleString()}</td>
              <td className="rate">{formatPercent(control.conversionRate)}%</td>
            </tr>
            <tr>
              <td className="variant-name treatment">Treatment (Get Started Free)</td>
              <td className="number">{treatment.exposures.toLocaleString()}</td>
              <td className="number">{treatment.conversions.toLocaleString()}</td>
              <td className="rate">{formatPercent(treatment.conversionRate)}%</td>
            </tr>
          </tbody>
        </table>
      </section>

      <section className="win-probability-section">
        <h2>Win Probability</h2>
        <div className="win-probability-bar">
          <div 
            className="bar-fill" 
            style={{ width: `${winProbabilityPercent}%` }}
          >
            <span className="bar-text">{winProbabilityPercent}%</span>
          </div>
          <div className="bar-labels">
            <span>Control wins</span>
            <span>Treatment wins</span>
          </div>
        </div>
        <p className="win-probability-desc">
          Probability that treatment beats control: <strong>{winProbabilityPercent}%</strong>
        </p>
      </section>

      <section className="lift-section">
        <h2>Expected Relative Lift</h2>
        <div className="lift-value">
          {expectedRelativeLift >= 0 ? '+' : ''}{formatLift(expectedRelativeLift)}%
        </div>
        <div className="lift-ci">
          95% Credible Interval: 
          <span className="ci-value">
            [{formatLift(relativeLiftCI[0])}%, {formatLift(relativeLiftCI[1])}%]
          </span>
        </div>
        <p className="lift-desc">
          {relativeLiftCI[0] > 0 
            ? '✅ Treatment is credibly better than control' 
            : relativeLiftCI[1] < 0 
              ? '❌ Control is credibly better than treatment' 
              : '⚠️ No credible difference detected (interval crosses zero)'}
        </p>
      </section>

      <section className="methodology">
        <h2>Methodology</h2>
        <ul>
          <li><strong>Bayesian Beta-Binomial model</strong> with uniform Beta(1,1) priors</li>
          <li>Posterior for each variant: Beta(1 + conversions, 1 + exposures - conversions)</li>
          <li>Monte Carlo simulation with 100,000 draws using Marsaglia-Tsang gamma sampler</li>
          <li>RNG is seeded for deterministic results</li>
          <li>When Flagsmith's own inference is available (non-null), it is used instead</li>
        </ul>
      </section>

      <div className="links">
        <a href="http://localhost:8000/project/1/environment/YOUR_DEV_ENV_KEY/experiments/1" target="_blank" rel="noopener noreferrer">
          View in Flagsmith Dashboard
        </a>
        <a href="/">← Back to Home</a>
        <a href="/flags">View Flag States</a>
      </div>

      <style jsx>{`
        .container {
          max-width: 900px;
          margin: 0 auto;
          padding: 2rem;
          font-family: var(--font-inter), system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        header {
          text-align: center;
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
        .source-badge {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem;
          background: #f0f4ff;
          border-radius: 8px;
          margin-bottom: 1.5rem;
          flex-wrap: wrap;
          gap: 1rem;
        }
        .source-label {
          padding: 0.5rem 1rem;
          border-radius: 6px;
          font-weight: 500;
          font-size: 0.9rem;
        }
        .source-flagsmith {
          background: #d1fae5;
          color: #065f46;
        }
        .source-computed {
          background: #e0e7ff;
          color: #3730a3;
        }
        .as-of {
          color: #666;
          font-size: 0.9rem;
        }
        .refresh-section {
          display: flex;
          align-items: center;
          gap: 1rem;
          flex-wrap: wrap;
          margin-bottom: 2rem;
          padding: 1rem;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 10px;
        }
        .btn-secondary {
          font-size: 0.875rem;
          font-weight: 600;
          padding: 0.625rem 1.25rem;
          border: 1px solid #e2e8f0;
          border-radius: 8px;
          cursor: pointer;
          transition: all 0.15s ease;
          background: #fff;
          color: #334155;
        }
        .btn-secondary:hover:not(:disabled) {
          background: #f8fafc;
          border-color: #cbd5e1;
          color: #635bff;
        }
        .btn-secondary:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }
        .last-refresh {
          font-size: 0.8125rem;
          color: #64748b;
        }
        .refresh-hint {
          font-size: 0.75rem;
          color: #94a3b8;
          margin: 0;
        }
        section {
          margin-bottom: 2rem;
        }
        section h2 {
          font-size: 1.3rem;
          color: #1a1a2e;
          margin-bottom: 1rem;
          padding-bottom: 0.5rem;
          border-bottom: 2px solid #e0e7ff;
        }
        .results-table {
          width: 100%;
          border-collapse: collapse;
          background: white;
          border-radius: 8px;
          overflow: hidden;
          box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
        }
        .results-table th,
        .results-table td {
          padding: 1rem;
          text-align: left;
          border-bottom: 1px solid #e5e7eb;
        }
        .results-table th {
          background: #f8fafc;
          font-weight: 600;
          color: #374151;
        }
        .results-table tr:last-child td {
          border-bottom: none;
        }
        .variant-name {
          font-weight: 500;
        }
        .variant-name.control {
          color: #3b82f6;
        }
        .variant-name.treatment {
          color: #10b981;
        }
        .number {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-size: 1.1rem;
        }
        .rate {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-size: 1.1rem;
          font-weight: 600;
        }
        .win-probability-bar {
          position: relative;
          height: 40px;
          background: #e5e7eb;
          border-radius: 20px;
          overflow: hidden;
          margin-bottom: 1rem;
        }
        .bar-fill {
          position: absolute;
          top: 0;
          left: 0;
          height: 100%;
          background: linear-gradient(90deg, #3b82f6 0%, #10b981 100%);
          border-radius: 20px;
          display: flex;
          align-items: center;
          justify-content: flex-end;
          padding-right: 1rem;
          transition: width 0.5s ease;
          min-width: 60px;
        }
        .bar-text {
          color: white;
          font-weight: 600;
          font-size: 1rem;
        }
        .bar-labels {
          display: flex;
          justify-content: space-between;
          margin-top: 0.5rem;
          color: #666;
          font-size: 0.85rem;
        }
        .win-probability-desc {
          text-align: center;
          color: #444;
          font-size: 1.1rem;
        }
        .lift-value {
          font-size: 3rem;
          font-weight: 700;
          color: #1a1a2e;
          text-align: center;
          margin-bottom: 0.5rem;
        }
        .lift-ci {
          text-align: center;
          color: #666;
          margin-bottom: 1rem;
        }
        .ci-value {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-weight: 600;
          color: #374151;
        }
        .lift-desc {
          text-align: center;
          font-size: 1rem;
          color: #444;
        }
        .methodology {
          background: #f8fafc;
          border-radius: 12px;
          padding: 1.5rem;
        }
        .methodology ul {
          margin: 0;
          padding-left: 1.5rem;
          line-height: 1.8;
          color: #444;
        }
        .methodology li {
          margin-bottom: 0.5rem;
        }
        .links {
          display: flex;
          gap: 1rem;
          justify-content: center;
          flex-wrap: wrap;
          margin-top: 2rem;
          padding-top: 2rem;
          border-top: 1px solid #e5e7eb;
        }
        .links a {
          display: inline-block;
          padding: 0.75rem 1.5rem;
          background: #667eea;
          color: white;
          text-decoration: none;
          border-radius: 8px;
          font-weight: 500;
          transition: background 0.2s;
        }
        .links a:hover {
          background: #5a6fd6;
        }
        .links a:nth-child(2),
        .links a:nth-child(3) {
          background: #9ca3af;
        }
        .links a:nth-child(2):hover,
        .links a:nth-child(3):hover {
          background: #7f8c8d;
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