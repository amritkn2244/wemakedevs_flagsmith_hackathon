'use client';

import { useEffect, useState, useCallback } from 'react';
import { getExperimentFlag, trackEvent, flushEvents, getFlagsmithClient } from '@/lib/flagsmith';

interface CTAButtonProps {
  flagKey?: string;
  onConversion?: () => void;
  onNewVisitor?: () => void;
}

export function CTAButton({ flagKey = 'cta_button', onConversion, onNewVisitor }: CTAButtonProps) {
  const [variant, setVariant] = useState<'variant_control' | 'variant_treatment' | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conversionRecorded, setConversionRecorded] = useState(false);
  const [userId, setUserId] = useState(() => `user_${Math.random().toString(36).substring(2, 15)}`);
  const [ctaHover, setCtaHover] = useState(false);

  const loadFlag = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const client = await getFlagsmithClient();
      await client.identify(userId);
      const flag = await client.getExperimentFlag(flagKey);
      if (flag) {
        setVariant(flag.variant as 'variant_control' | 'variant_treatment');
      } else {
        setError('No variant returned from Flagsmith');
      }
    } catch {
      setError('Flagsmith is unreachable - start it with docker compose up -d');
    } finally {
      setLoading(false);
    }
  }, [flagKey, userId]);

  useEffect(() => {
    let mounted = true;

    loadFlag();

    return () => {
      mounted = false;
      flushEvents().catch(console.error);
    };
  }, [loadFlag]);

  const handleClick = async () => {
    try {
      await trackEvent('cta_click', 1);
      setConversionRecorded(true);
      onConversion?.();
    } catch (error) {
      console.error('Failed to track conversion:', error);
    }
  };

  const handleNewVisitor = () => {
    const newUserId = `user_${Math.random().toString(36).substring(2, 15)}`;
    setUserId(newUserId);
    setConversionRecorded(false);
    setVariant(null);
    onNewVisitor?.();
  };

  // Base container style
  const containerStyle: React.CSSProperties = {
    padding: '32px',
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: '20px',
    width: '100%',
    maxWidth: '420px',
    margin: '0 auto',
  };

  // Loading state
  if (loading) {
    return (
      <div style={containerStyle}>
        <button
          disabled
          style={{
            minHeight: '56px',
            padding: '0 40px',
            fontSize: '18px',
            fontWeight: 700,
            color: '#fff',
            background: '#E2E8F0',
            border: 'none',
            borderRadius: '12px',
            cursor: 'not-allowed',
          }}
        >
          Loading…
        </button>
      </div>
    );
  }

  // Error state
  if (error) {
    return (
      <div style={containerStyle}>
        <p style={{
          padding: '16px 24px',
          background: '#FEF2F2',
          border: '1px solid #FECACA',
          borderRadius: '10px',
          color: '#DC2626',
          fontWeight: 500,
          fontSize: '14px',
          textAlign: 'center',
          maxWidth: '400px',
          margin: 0,
        }}>
          {error}
        </p>
        <button
          onClick={handleNewVisitor}
          style={{
            background: '#fff',
            color: '#374151',
            border: '1px solid #D1D5DB',
            borderRadius: '10px',
            padding: '10px 20px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          Try Again
        </button>
      </div>
    );
  }

  const isControl = variant === 'variant_control';
  const buttonText = isControl ? 'Sign Up' : 'Get Started Free';
  const variantLabel = variant || 'unknown';

  const ctaStyle: React.CSSProperties = {
    minHeight: '56px',
    padding: '0 40px',
    fontSize: '18px',
    fontWeight: 700,
    color: '#fff',
    background: ctaHover ? '#5A2BE0' : '#6837FC',
    border: 'none',
    borderRadius: '12px',
    cursor: 'pointer',
    boxShadow: '0 8px 24px rgba(104,55,252,0.35)',
    transition: 'all 0.15s ease',
    transform: ctaHover ? 'translateY(-1px)' : 'translateY(0)',
  };

  const isTreatment = variant === 'variant_treatment';
  const variantPillStyle: React.CSSProperties = {
    display: 'inline-block',
    padding: '4px 12px',
    borderRadius: '999px',
    fontSize: '14px',
    fontWeight: 600,
    fontFamily: 'ui-monospace, SFMono-Regular, monospace',
    background: '#EEF2FF',
    color: '#635BFF',
  };

  const conversionStyle: React.CSSProperties = {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    padding: '10px 16px',
    background: '#ECFDF5',
    color: '#065F46',
    borderRadius: '10px',
    fontWeight: 600,
    fontSize: '14px',
    animation: 'slideIn 0.2s ease',
  };

  const newVisitorButtonStyle: React.CSSProperties = {
    background: '#fff',
    color: '#374151',
    border: '1px solid #D1D5DB',
    borderRadius: '10px',
    padding: '10px 20px',
    fontSize: '14px',
    fontWeight: 600,
    cursor: 'pointer',
    transition: 'all 0.15s ease',
  };

  const captionStyle: React.CSSProperties = {
    fontSize: '12px',
    color: '#6B7280',
    margin: 0,
    textAlign: 'center',
  };

  return (
    <div style={containerStyle}>
      <button
        style={ctaStyle}
        onClick={handleClick}
        onMouseEnter={() => setCtaHover(true)}
        onMouseLeave={() => setCtaHover(false)}
        data-variant={variantLabel}
      >
        {buttonText}
      </button>

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <span style={{ fontSize: '14px', fontWeight: 500, color: '#374151' }}>You are seeing:</span>
        <span style={variantPillStyle}>{variantLabel}</span>
      </div>

      {conversionRecorded && (
        <p style={conversionStyle}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" aria-hidden="true">
            <polyline points="20 6 9 17 4 12" />
          </svg>
          Conversion recorded (cta_click sent to Flagsmith)
        </p>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', width: '100%' }}>
        <button
          style={newVisitorButtonStyle}
          onClick={handleNewVisitor}
          onMouseEnter={(e) => { e.currentTarget.style.background = '#F9FAFB'; e.currentTarget.style.borderColor = '#9CA3AF'; }}
          onMouseLeave={(e) => { e.currentTarget.style.background = '#fff'; e.currentTarget.style.borderColor = '#D1D5DB'; }}
        >
          New Visitor
        </button>
        <p style={captionStyle}>Simulates a different visitor</p>
      </div>

      <style jsx global>{`
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(-6px); }
          to { opacity: 1; transform: translateY(0); }
        }
      `}</style>
    </div>
  );
}