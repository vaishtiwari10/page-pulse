import React, { useState } from 'react';
import {
  Activity,
  Link2,
  Server,
  Clock,
  Type,
  AlignLeft,
  Heading1,
  Image,
  BookOpen,
  Cpu,
  ShieldAlert
} from 'lucide-react';

interface AuditResult {
  url: string;
  httpStatus: number;
  responseTimeMs: number;
  pageTitle: string | null;
  metaDescription: string | null;
  h1Count: number;
  imagesMissingAlt: number;
  wordCount: number;
  timestamp: string;
}

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AuditResult | null>(null);

  const handleAudit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = 'https://' + targetUrl;
      setUrl(targetUrl);
    }

    try {
      const response = await fetch('/api/audit', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ url: targetUrl }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || `Server returned status ${response.status}`);
      }

      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Failed to connect to the diagnostic server.');
    } finally {
      setLoading(false);
    }
  };

  // Diagnostic Evaluators
  const getHttpStatusEvaluation = (status: number) => {
    if (status >= 200 && status < 300) {
      return { isFailing: false, desc: 'OK: Standard successful response.', diagnosis: 'STABLE_SIGNAL' };
    }
    if (status >= 300 && status < 400) {
      return { isFailing: true, desc: 'REDIRECT: Additional routing hop required.', diagnosis: 'REDIRECT_DEVIATION' };
    }
    return { isFailing: true, desc: 'ERROR: Target server responded with error status.', diagnosis: 'SIGNAL_INTERRUPTED' };
  };

  const getResponseTimeEvaluation = (time: number) => {
    if (time < 300) {
      return { isFailing: false, desc: 'LATENCY_NOMINAL: Outstanding round-trip timing.', level: 'success' };
    }
    if (time < 800) {
      return { isFailing: false, desc: 'LATENCY_MODERATE: Delays detected. Optimize assets.', level: 'warning' };
    }
    return { isFailing: true, desc: 'LATENCY_CRITICAL: High lag. Harmful to conversion metrics.', level: 'danger' };
  };

  const getTitleEvaluation = (title: string | null) => {
    if (!title) {
      return { isFailing: true, desc: 'META_MISSING: No title element exists. Severe indexing warning.' };
    }
    const len = title.length;
    if (len < 30) {
      return { isFailing: true, desc: `META_SHORT: ${len} chars. Content tags should be 30-60 chars for indexers.` };
    }
    if (len > 60) {
      return { isFailing: true, desc: `META_LONG: ${len} chars. Text might get cropped on search layouts.` };
    }
    return { isFailing: false, desc: `META_OPTIMAL: ${len} chars. Perfect structural length.` };
  };

  const getDescriptionEvaluation = (desc: string | null) => {
    if (!desc) {
      return { isFailing: true, desc: 'META_MISSING: No description tag. Search snippets will be scraped arbitrarily.' };
    }
    const len = desc.length;
    if (len < 120) {
      return { isFailing: true, desc: `META_SHORT: ${len} chars. Content summaries should be 120-160 chars.` };
    }
    if (len > 160) {
      return { isFailing: true, desc: `META_LONG: ${len} chars. Description text exceeds truncation boundary.` };
    }
    return { isFailing: false, desc: `META_OPTIMAL: ${len} chars. Perfect descriptive volume.` };
  };

  const getH1Evaluation = (count: number) => {
    if (count === 1) {
      return { isFailing: false, desc: 'STRUCT_OK: Exactly one primary heading defines the document scope.' };
    }
    if (count === 0) {
      return { isFailing: true, desc: 'STRUCT_MISSING: <h1> tag missing. Unstructured page scope.' };
    }
    return { isFailing: true, desc: `STRUCT_EXCESS: ${count} tags. Standard formatting recommends exactly one <h1>.` };
  };

  const getAltEvaluation = (missing: number) => {
    if (missing === 0) {
      return { isFailing: false, desc: 'ACCESS_NOMINAL: All images have alternative text attributes.' };
    }
    return { isFailing: true, desc: `ACCESS_WARNING: ${missing} image(s) lack alternative descriptions.` };
  };

  const getWordCountEvaluation = (count: number) => {
    if (count < 250) {
      return { isFailing: true, desc: `TEXT_THIN: ${count} words. Low indexing presence detected.` };
    }
    return { isFailing: false, desc: `TEXT_RICH: ${count} words. Robust content mass.` };
  };

  return (
    <>
      <header className="telemetry-header">
        <div>
          <div className="system-title-container">
            <div className="system-logo">
              <Cpu size={30} strokeWidth={1.5} />
            </div>
            <h1 className="system-title">Page Pulse</h1>
          </div>
          <p className="system-subtitle">Clinical Web Vitals & Diagnostic Scanner</p>
        </div>
        <div className="system-id-box">
          SYS.LOC: LOCAL_PORT_3001<br />
          SYS.STATUS: TELEMETRY_ACTIVE<br />
          REF: DI_HEROES_TASK
        </div>
      </header>

      <main style={{ flex: 1 }}>
        {/* Console Audit Bay Panel */}
        <section className="console-panel">
          <div className="console-bay-header">
            <span>[ SYSTEM_AUDIT_BAY_01 ]</span>
            <span>ENTER URL SAMPLE FOR BONE_SCAN</span>
          </div>
          <form className="console-bay-form" onSubmit={handleAudit}>
            <div className="console-input-wrapper">
              <Link2 className="console-input-icon" size={18} />
              <input
                type="text"
                className="console-url-input"
                placeholder="https://target-domain.com"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                disabled={loading}
              />
            </div>
            <button className="console-audit-button" type="submit" disabled={loading || !url.trim()}>
              {loading ? 'RUNNING_SCAN...' : 'RUN_DIAGNOSTIC'}
            </button>
          </form>
        </section>

        {/* Loading Scanner Beam Moment */}
        {loading && (
          <div className="scanning-container animate-slide-in">
            <div className="scanning-sweep-beam"></div>
            <Activity className="system-logo" size={38} style={{ color: 'var(--health-cyan)' }} />
            <div>
              <div className="scanning-label">Scanning Site Anatomy...</div>
              <div className="scanning-subtext" style={{ textAlign: 'center', marginTop: '0.25rem' }}>
                Fetching raw stream | Confirming content type | Stripping style nodes
              </div>
            </div>
          </div>
        )}

        {/* Error panel */}
        {error && (
          <div className="telemetry-error-card">
            <ShieldAlert className="error-icon" size={24} style={{ color: 'var(--warning-rose)' }} />
            <div>
              <h3 className="error-title-bracket">[ DIAGNOSTIC_FAULT_DETECTED ]</h3>
              <p style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>{error}</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Verify destination protocol (http/https), active connectivity, and HTML headers.
              </p>
            </div>
          </div>
        )}

        {/* Audit Results Dashboard */}
        {result && !loading && (
          <section className="animate-slide-in">
            <div className="readout-top-row">
              <div>
                <span className="readout-title">Anatomy Report: </span>
                <span className="readout-url">{result.url}</span>
              </div>
              <span className="readout-timestamp">
                TIMESTAMP: {new Date(result.timestamp).toISOString()}
              </span>
            </div>

            <div className="anatomy-board">
              
              {/* Left Column: Vitals & Signals */}
              <div className="anatomy-section">
                <div className="anatomy-section-title">01. Web Vitals & Signal Strength</div>

                {/* HTTP Status Code */}
                <div className={`telemetry-card ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Status Code</span>
                    <Server size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container">
                    <span className={`status-bracket ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : ''}`}>[</span>
                    <span className="telemetry-value">{result.httpStatus}</span>
                    <span className={`status-bracket ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : ''}`}>]</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span style={{ color: getHttpStatusEvaluation(result.httpStatus).isFailing ? 'var(--warning-rose)' : 'var(--health-cyan)', fontFamily: 'var(--font-display)', fontSize: '0.8rem' }}>
                      {getHttpStatusEvaluation(result.httpStatus).diagnosis}
                    </span>
                    <span>|</span>
                    <span>{getHttpStatusEvaluation(result.httpStatus).desc}</span>
                  </div>
                </div>

                {/* Response Time with Signature ECG wave */}
                <div className={`telemetry-card ${getResponseTimeEvaluation(result.responseTimeMs).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Response Time</span>
                    <Clock size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                    <div>
                      <span className="telemetry-value">{result.responseTimeMs}</span>
                      <span className="telemetry-unit">ms</span>
                    </div>
                    {/* ECG wave animation changes speed based on response speed */}
                    <svg className="ecg-wave-svg" viewBox="0 0 100 30">
                      <path
                        className={`ecg-wave-path ${getResponseTimeEvaluation(result.responseTimeMs).isFailing ? 'slow' : ''}`}
                        d="M 0,15 L 20,15 L 25,5 L 30,25 L 35,15 L 55,15 L 60,5 L 65,25 L 70,15 L 100,15"
                      />
                    </svg>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getResponseTimeEvaluation(result.responseTimeMs).desc}</span>
                  </div>
                </div>

                {/* Word Count */}
                <div className={`telemetry-card ${getWordCountEvaluation(result.wordCount).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Content Mass</span>
                    <BookOpen size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container">
                    <span className="telemetry-value">{result.wordCount}</span>
                    <span className="telemetry-unit">words</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getWordCountEvaluation(result.wordCount).desc}</span>
                  </div>
                </div>
              </div>

              {/* Right Column: Anatomy Scan */}
              <div className="anatomy-section">
                <div className="anatomy-section-title">02. Structure & Accessibility Bones</div>

                {/* H1 Headings */}
                <div className={`telemetry-card ${getH1Evaluation(result.h1Count).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">H1 Heading Count</span>
                    <Heading1 size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container">
                    <span className="telemetry-value">{result.h1Count}</span>
                    <span className="telemetry-unit">tags</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getH1Evaluation(result.h1Count).desc}</span>
                  </div>
                </div>

                {/* Images Missing Alt */}
                <div className={`telemetry-card ${getAltEvaluation(result.imagesMissingAlt).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Alt Accessibility Gaps</span>
                    <Image size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container">
                    <span className="telemetry-value">{result.imagesMissingAlt}</span>
                    <span className="telemetry-unit">missing alt</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getAltEvaluation(result.imagesMissingAlt).desc}</span>
                  </div>
                </div>

                {/* Page Title */}
                <div className={`telemetry-card span-column ${getTitleEvaluation(result.pageTitle).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Page Title Readout</span>
                    <Type size={18} className="telemetry-icon-box" />
                  </div>
                  <div className={`text-readout-box ${!result.pageTitle ? 'empty' : ''}`}>
                    {result.pageTitle || 'NULL / MISSING'}
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getTitleEvaluation(result.pageTitle).desc}</span>
                  </div>
                </div>

                {/* Meta Description */}
                <div className={`telemetry-card span-column ${getDescriptionEvaluation(result.metaDescription).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Meta Description Readout</span>
                    <AlignLeft size={18} className="telemetry-icon-box" />
                  </div>
                  <div className={`text-readout-box ${!result.metaDescription ? 'empty' : ''}`} style={{ fontSize: '0.85rem' }}>
                    {result.metaDescription || 'NULL / MISSING'}
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getDescriptionEvaluation(result.metaDescription).desc}</span>
                  </div>
                </div>

              </div>

            </div>
          </section>
        )}
      </main>

      <footer className="telemetry-footer">
        <div>
          PAGE PULSE SYSTEM DIAGNOSTICS © {new Date().getFullYear()}
        </div>
        <div>
          <a href="https://digitalheroesco.com" target="_blank" rel="noopener noreferrer" className="telemetry-footer-link">
            Built for Digital Heroes Training Task
          </a>
          <span> | POWER: EXPRESS_REACT_CHEERIO</span>
        </div>
      </footer>
    </>
  );
}
