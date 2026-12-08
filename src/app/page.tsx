'use client';

import { useEffect, useState, useCallback } from 'react';
import { CTAButton } from '@/components/CTAButton';

interface ExperimentResults {
  control: {
    variant: string;
    exposures: number;
    conversions: number;
    conversionRate: number;
  };
  treatment: {
    variant: string;
    exposures: number;
    conversions: number;
    conversionRate: number;
  };
  chanceTreatmentBeatsControl: number;
  expectedRelativeLift: number;
  relativeLiftCI: [number, number];
  source: 'flagsmith' | 'computed-by-this-kit';
  asOf: string;
}

export default function Home() {
  const [results, setResults] = useState<ExperimentResults | null>(null);
  const [resultsError, setResultsError] = useState<string | null>(null);
  const [loadingResults, setLoadingResults] = useState(true);
  const [lastConversionTrigger, setLastConversionTrigger] = useState(0);

  const fetchResults = useCallback(async () => {
    try {
      const response = await fetch('/api/results', { cache: 'no-store' });
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const data: ExperimentResults = await response.json();
      setResults(data);
      setResultsError(null);
    } catch {
      setResultsError('Results unavailable - is Flagsmith running?');
      setResults(null);
    } finally {
      setLoadingResults(false);
    }
  }, []);

  // Initial fetch and 15-second interval
  useEffect(() => {
    fetchResults();
    const interval = setInterval(fetchResults, 15000);
    return () => clearInterval(interval);
  }, [fetchResults]);

  // Refresh after conversion
  useEffect(() => {
    if (lastConversionTrigger) {
      fetchResults();
    }
  }, [lastConversionTrigger, fetchResults]);

  const handleConversion = useCallback(() => {
    setLastConversionTrigger(Date.now());
  }, []);

  const formatPercent = (value: number) => (value * 100).toFixed(2);
  const formatWinProb = (value: number) => (value * 100).toFixed(1);

  return (
    <main className="main">
      <div className="container">
        <header className="header">
          <span className="eyebrow">TOGGLE WARS · TRACK 3</span>
          <h1>Flagsmith Experiment Starter</h1>
          <p className="subtitle">Self-hosted A/B testing with feature flags</p>
        </header>

        <section className="experiment-section">
          <div className="experiment-card">
            <div className="card-header">
              <h2>Live Experiment Preview</h2>
              <div className="status-badge">
                <span className="status-dot" aria-hidden="true"></span>
                <span>Experiment Active</span>
              </div>
            </div>
            <div className="card-divider" />
            <CTAButton flagKey="cta_button" onConversion={handleConversion} />
          </div>

          <div className="results-card">
            <div className="card-header">
              <h2>Live Results</h2>
              {loadingResults && <span className="loading-indicator">Refreshing…</span>}
            </div>
            <div className="card-divider" />
            
            {resultsError && !results && (
              <div className="results-error">
                {resultsError}
              </div>
            )}

            {results && (
              <>
                <div className="results-table-container">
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
                        <td>
                          <span className="variant-name control">Control</span>
                        </td>
                        <td className="number">{results.control.exposures.toLocaleString()}</td>
                        <td className="number">{results.control.conversions.toLocaleString()}</td>
                        <td className="rate">{formatPercent(results.control.conversionRate)}%</td>
                      </tr>
                      <tr>
                        <td>
                          <span className="variant-name treatment">Treatment</span>
                        </td>
                        <td className="number">{results.treatment.exposures.toLocaleString()}</td>
                        <td className="number">{results.treatment.conversions.toLocaleString()}</td>
                        <td className="rate">{formatPercent(results.treatment.conversionRate)}%</td>
                      </tr>
                    </tbody>
                  </table>
                </div>

                <div className="win-prob-section">
                  <div className="win-prob-header">
                    <span>Treatment Win Probability</span>
                    <span className="win-prob-value">{formatWinProb(results.chanceTreatmentBeatsControl)}%</span>
                  </div>
                  <div className="progress-bar">
                    <div 
                      className="progress-fill" 
                      style={{ width: `${results.chanceTreatmentBeatsControl * 100}%` }}
                    />
                  </div>
                </div>

                <div className="results-meta">
                  <span className="source-badge">
                    Source: {results.source === 'flagsmith' ? 'Flagsmith' : 'Computed by this kit'}
                  </span>
                  <span className="as-of">
                    As of: {new Date(results.asOf).toLocaleString()}
                  </span>
                </div>
              </>
            )}
          </div>
        </section>

        <footer className="footer">
          <a href="http://localhost:8000" target="_blank" rel="noopener noreferrer" className="nav-link">
            Flagsmith Dashboard
          </a>
          {process.env.NEXT_PUBLIC_EXPERIMENT_URL ? (
            <a href={process.env.NEXT_PUBLIC_EXPERIMENT_URL} target="_blank" rel="noopener noreferrer" className="nav-link">
              Experiment Results
            </a>
          ) : (
            <span className="nav-hint">Run pnpm bootstrap first</span>
          )}
          <a href="/results" className="nav-link">
            Win Probability & Lift
          </a>
        </footer>
      </div>

      <style jsx>{`
        .main {
          min-height: 100vh;
          background: #F8FAFC;
          font-family: var(--font-inter), system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
        }
        .container {
          max-width: 760px;
          margin: 0 auto;
          padding: 4rem 1.5rem 5rem;
        }
        .header {
          text-align: center;
          margin-bottom: 3rem;
        }
        .eyebrow {
          display: inline-block;
          font-size: 0.7rem;
          font-weight: 600;
          letter-spacing: 0.12em;
          text-transform: uppercase;
          color: #635BFF;
          margin-bottom: 1rem;
        }
        .header h1 {
          font-size: clamp(2.25rem, 4.5vw, 3rem);
          font-weight: 800;
          line-height: 1.15;
          color: #0F172A;
          margin: 0 0 0.75rem;
          letter-spacing: -0.02em;
        }
        .subtitle {
          font-size: 1.125rem;
          color: #64748B;
          margin: 0;
          font-weight: 400;
          max-width: 600px;
          margin-left: auto;
          margin-right: auto;
        }
        .experiment-section {
          display: flex;
          flex-direction: column;
          gap: 1.5rem;
          margin-bottom: 3rem;
        }
        .experiment-card,
        .results-card {
          background: #FFFFFF;
          border: 1px solid #E2E8F0;
          border-radius: 16px;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04), 0 1px 2px rgba(15, 23, 42, 0.06);
          overflow: hidden;
        }
        .card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 1.5rem 2rem;
          border-bottom: 1px solid #E2E8F0;
        }
        .card-header h2 {
          font-size: 1.125rem;
          font-weight: 700;
          color: #0F172A;
          margin: 0;
        }
        .status-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          font-size: 0.75rem;
          font-weight: 500;
          color: #64748B;
          padding: 0.375rem 0.75rem;
          background: #F1F5F9;
          border-radius: 9999px;
        }
        .status-dot {
          width: 6px;
          height: 6px;
          border-radius: 50%;
          background: #16A34A;
          flex-shrink: 0;
        }
        .loading-indicator {
          font-size: 0.75rem;
          font-weight: 500;
          color: #635BFF;
          padding: 0.375rem 0.75rem;
          background: #EEF2FF;
          border-radius: 9999px;
        }
        .card-divider {
          height: 1px;
          background: #E2E8F0;
        }
        
        /* Results */
        .results-error {
          padding: 2rem;
          text-align: center;
          color: #DC2626;
          font-weight: 500;
          font-size: 0.875rem;
        }
        .results-table-container {
          padding: 1.5rem 2rem;
          overflow-x: auto;
        }
        .results-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 0.875rem;
        }
        .results-table th {
          text-align: left;
          padding: 0.75rem 1rem;
          font-weight: 600;
          color: #64748B;
          border-bottom: 1px solid #E2E8F0;
          font-size: 0.75rem;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .results-table td {
          padding: 1rem;
          border-bottom: 1px solid #E2E8F0;
          color: #0F172A;
        }
        .results-table tr:last-child td {
          border-bottom: none;
        }
        .variant-name {
          display: inline-flex;
          align-items: center;
          gap: 0.5rem;
          font-weight: 600;
        }
        .variant-name::before {
          content: '';
          width: 8px;
          height: 8px;
          border-radius: 50%;
        }
        .variant-name.control::before {
          background: #F87171;
        }
        .variant-name.treatment::before {
          background: #4ADE80;
        }
        .number {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-weight: 500;
        }
        .rate {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-weight: 600;
          color: #635BFF;
        }
        
        .win-prob-section {
          padding: 1.5rem 2rem;
          border-top: 1px solid #E2E8F0;
          background: #F8FAFC;
        }
        .win-prob-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          margin-bottom: 0.75rem;
        }
        .win-prob-header span:first-child {
          font-weight: 600;
          color: #0F172A;
          font-size: 0.875rem;
        }
        .win-prob-value {
          font-family: var(--font-inter), ui-monospace, SFMono-Regular, monospace;
          font-size: 1.5rem;
          font-weight: 700;
          color: #635BFF;
        }
        .progress-bar {
          height: 6px;
          background: #E2E8F0;
          border-radius: 3px;
          overflow: hidden;
        }
        .progress-fill {
          height: 100%;
          background: #635BFF;
          border-radius: 3px;
          transition: width 0.3s ease;
        }
        
        .results-meta {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 1rem 2rem;
          border-top: 1px solid #E2E8F0;
          font-size: 0.75rem;
          color: #64748B;
        }
        .source-badge {
          display: inline-flex;
          align-items: center;
          gap: 0.375rem;
          padding: 0.25rem 0.625rem;
          background: #EEF2FF;
          color: #635BFF;
          border-radius: 9999px;
          font-weight: 500;
        }
        .as-of {
          color: #94A3B8;
        }
        
/* Footer */
        .footer {
          display: flex;
          gap: 1rem;
          justify-content: center;
          flex-wrap: wrap;
          padding-top: 1.5rem;
        }
        .nav-link {
          font-size: 0.875rem;
          font-weight: 600;
          padding: 0.75rem 1.5rem;
          border: 1px solid #E2E8F0;
          border-radius: 10px;
          cursor: pointer;
          transition: all 0.15s ease;
          background: #FFFFFF;
          color: #0F172A;
          text-decoration: none;
          display: inline-flex;
          align-items: center;
          box-shadow: 0 1px 2px rgba(15, 23, 42, 0.03);
        }
        .nav-link:hover {
          background: #F8FAFC;
          border-color: #CBD5E1;
          color: #635BFF;
          text-decoration: none;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08);
        }
        .nav-link:focus-visible {
          outline: none;
          box-shadow: 0 0 0 3px rgba(99, 91, 255, 0.3), 0 1px 2px rgba(15, 23, 42, 0.03);
        }
        .nav-hint {
          font-size: 0.875rem;
          font-weight: 500;
          color: #94A3B8;
          padding: 0.75rem 1.5rem;
          border: 1px dashed #E2E8F0;
          border-radius: 10px;
          background: #F8FAFC;
          display: inline-flex;
          align-items: center;
        }
        
        /* Responsive */
        @media (max-width: 640px) {
          .container {
            padding: 2.5rem 1rem 3.5rem;
          }
          .header {
            margin-bottom: 2rem;
          }
          .experiment-card,
          .results-card {
            border-radius: 12px;
          }
          .card-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.75rem;
            padding: 1.25rem 1.5rem;
          }
          .results-table-container {
            padding: 1rem 1.5rem;
          }
          .win-prob-section {
            padding: 1rem 1.5rem;
          }
          .results-meta {
            flex-direction: column;
            gap: 0.5rem;
            text-align: center;
            padding: 1rem 1.5rem;
          }
          .footer {
            flex-direction: column;
            align-items: stretch;
          }
          .nav-link {
            justify-content: center;
          }
        }
      `}</style>
    </main>
  );
}