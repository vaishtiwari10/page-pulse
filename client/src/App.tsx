import React, { useState, useEffect } from 'react';
import {
  Activity,
  Link2,
  Server,
  Clock,
  Cpu,
  ShieldAlert,
  ListTodo,
  TrendingUp,
  FileCode,
  Copy,
  Download,
  History,
  Trash2
} from 'lucide-react';

interface ChecklistItem {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

interface AuditResult {
  url: string;
  httpStatus: number;
  responseTimeMs: number;
  pageTitle: string | null;
  metaDescription: string | null;
  h1Count: number;
  imagesMissingAlt: number;
  wordCount: number;
  seoScore: number;
  seoChecklist: ChecklistItem[];
  htmlSizeKb: number;
  imageCount: number;
  linkCount: number;
  internalLinkCount: number;
  externalLinkCount: number;
  aiSummary: string | null;
  timestamp: string;
}

export default function App() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [progressMessage, setProgressMessage] = useState('Establishing link...');
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AuditResult | null>(null);
  const [history, setHistory] = useState<AuditResult[]>([]);

  // Load history from LocalStorage
  useEffect(() => {
    const saved = localStorage.getItem('pagepulse_history');
    if (saved) {
      try {
        setHistory(JSON.parse(saved));
      } catch (_) {}
    }
  }, []);

  const addToHistory = (report: AuditResult) => {
    setHistory((prev) => {
      // Avoid duplicate URLs in recent logs, keep last 5
      const filtered = prev.filter((item) => item.url !== report.url);
      const updated = [report, ...filtered].slice(0, 5);
      localStorage.setItem('pagepulse_history', JSON.stringify(updated));
      return updated;
    });
  };

  const clearHistory = () => {
    localStorage.removeItem('pagepulse_history');
    setHistory([]);
  };

  const handleAudit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);
    setProgressMessage('Initializing link parameters...');

    let targetUrl = url.trim();
    if (!/^https?:\/\//i.test(targetUrl)) {
      targetUrl = 'https://' + targetUrl;
      setUrl(targetUrl);
    }

    // Open EventSource SSE stream
    const eventSource = new EventSource(`/api/audit/stream?url=${encodeURIComponent(targetUrl)}`);

    eventSource.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        if (payload.status === 'fetching' || payload.status === 'parsing' || payload.status === 'ai') {
          setProgressMessage(payload.message);
        } else if (payload.status === 'complete') {
          setResult(payload.data);
          addToHistory(payload.data);
          setLoading(false);
          eventSource.close();
        } else if (payload.status === 'error') {
          setError(payload.message);
          setLoading(false);
          eventSource.close();
        }
      } catch (err) {
        setError('Error deconstructing telemetry server event stream.');
        setLoading(false);
        eventSource.close();
      }
    };

    eventSource.onerror = () => {
      setError('Telemetry stream connection was interrupted. Check your network or API status.');
      setLoading(false);
      eventSource.close();
    };
  };

  const copyToClipboard = () => {
    if (!result) return;
    navigator.clipboard.writeText(JSON.stringify(result, null, 2));
    alert('JSON data copied to clipboard.');
  };

  const downloadReport = () => {
    if (!result) return;
    const blob = new Blob([JSON.stringify(result, null, 2)], { type: 'application/json' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `pagepulse_audit_${new URL(result.url).hostname}.json`;
    link.click();
    URL.revokeObjectURL(blobUrl);
  };

  // Evaluation Helpers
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
      return { isFailing: false, desc: 'LATENCY_NOMINAL' };
    }
    if (time < 800) {
      return { isFailing: false, desc: 'LATENCY_MODERATE' };
    }
    return { isFailing: true, desc: 'LATENCY_CRITICAL' };
  };

  const getChecklistIcon = (status: 'pass' | 'warn' | 'fail') => {
    if (status === 'pass') return <span style={{ color: 'var(--health-cyan)', fontWeight: 'bold' }}>✔</span>;
    if (status === 'warn') return <span style={{ color: 'var(--text-secondary)', fontWeight: 'bold' }}>⚠</span>;
    return <span style={{ color: 'var(--warning-rose)', fontWeight: 'bold' }}>✘</span>;
  };

  return (
    <>
      <header className="telemetry-header">
        <div>
          <div className="system-title-container">
            <div className="system-logo">
              <Cpu size={30} strokeWidth={1.5} />
            </div>
            <h1 className="system-title">PagePulse AI</h1>
          </div>
          <p className="system-subtitle">AI-Powered Website Health & SEO Auditor</p>
        </div>
        <div className="system-id-box">
          SYS.LOC: LOCAL_PORT_3001<br />
          SYS.STATUS: TELEMETRY_ACTIVE<br />
          REF: DI_HEROES_TASK_A
        </div>
      </header>

      <main style={{ flex: 1 }}>
        
        {/* Input Console */}
        <section className="console-panel">
          <div className="console-bay-header">
            <span>[ SYSTEM_AUDIT_BAY_01 ]</span>
            <span>ENTER URL FOR AI BONE_SCAN</span>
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

        {/* Loading Sweep State */}
        {loading && (
          <div className="scanning-container animate-slide-in" style={{ marginBottom: '2rem' }}>
            <div className="scanning-sweep-beam"></div>
            <Activity className="system-logo" size={38} style={{ color: 'var(--health-cyan)' }} />
            <div>
              <div className="scanning-label">{progressMessage}</div>
              <div className="scanning-subtext" style={{ textAlign: 'center', marginTop: '0.25rem' }}>
                Aborting active nodes | Parsing DOM structure | Consulting LLM providers
              </div>
            </div>
          </div>
        )}

        {/* Error logger */}
        {error && (
          <div className="telemetry-error-card">
            <ShieldAlert className="error-icon" size={24} style={{ color: 'var(--warning-rose)' }} />
            <div>
              <h3 className="error-title-bracket">[ DIAGNOSTIC_FAULT_DETECTED ]</h3>
              <p style={{ fontSize: '0.95rem', color: 'var(--text-primary)' }}>{error}</p>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', marginTop: '0.25rem' }}>
                Verify destination protocol, DNS status, and local network configurations.
              </p>
            </div>
          </div>
        )}

        {/* Results readout */}
        {result && !loading && (
          <section className="animate-slide-in" style={{ marginBottom: '2.5rem' }}>
            <div className="readout-top-row">
              <div>
                <span className="readout-title">Anatomy Report: </span>
                <span className="readout-url">{result.url}</span>
              </div>
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <button onClick={copyToClipboard} className="telemetry-footer-link" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', fontFamily: 'var(--font-display)', fontSize: '0.75rem' }}>
                  <Copy size={13} /> COPY_JSON
                </button>
                <button onClick={downloadReport} className="telemetry-footer-link" style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', fontFamily: 'var(--font-display)', fontSize: '0.75rem' }}>
                  <Download size={13} /> DOWNLOAD_REPORT
                </button>
              </div>
            </div>

            <div className="anatomy-board">
              
              {/* Column 1: Vitals & Performance */}
              <div className="anatomy-section">
                <div className="anatomy-section-title">01. Web Vitals & Signals</div>

                {/* Score panel */}
                <div className={`telemetry-card ${result.seoScore >= 80 ? 'passing' : result.seoScore >= 50 ? '' : 'failing'}`} style={{ minHeight: '160px' }}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">SEO Health Score</span>
                    <TrendingUp size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container" style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                    <span className={`status-bracket ${result.seoScore < 50 ? 'failing' : ''}`}>[</span>
                    <span className="telemetry-value" style={{ fontSize: '3rem', color: result.seoScore >= 80 ? 'var(--health-cyan)' : result.seoScore >= 50 ? 'var(--text-primary)' : 'var(--warning-rose)' }}>
                      {result.seoScore}
                    </span>
                    <span className={`status-bracket ${result.seoScore < 50 ? 'failing' : ''}`}>]</span>
                    <span className="telemetry-unit" style={{ fontSize: '1rem' }}>/ 100 max</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>STATUS: </span>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600, color: result.seoScore >= 80 ? 'var(--health-cyan)' : 'var(--text-secondary)' }}>
                      {result.seoScore >= 80 ? 'NOMINAL' : result.seoScore >= 50 ? 'WARNING_DEVIATION' : 'CRITICAL_FAULT'}
                    </span>
                  </div>
                </div>

                {/* Status code */}
                <div className={`telemetry-card ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">HTTP Status Code</span>
                    <Server size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container">
                    <span className={`status-bracket ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : ''}`}>[</span>
                    <span className="telemetry-value">{result.httpStatus}</span>
                    <span className={`status-bracket ${getHttpStatusEvaluation(result.httpStatus).isFailing ? 'failing' : ''}`}>]</span>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>{getHttpStatusEvaluation(result.httpStatus).desc}</span>
                  </div>
                </div>

                {/* Response speed */}
                <div className={`telemetry-card ${getResponseTimeEvaluation(result.responseTimeMs).isFailing ? 'failing' : 'passing'}`}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Response Time</span>
                    <Clock size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="telemetry-value-container" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <span className="telemetry-value">{result.responseTimeMs}</span>
                      <span className="telemetry-unit">ms</span>
                    </div>
                    <svg className="ecg-wave-svg" viewBox="0 0 100 30">
                      <path
                        className={`ecg-wave-path ${getResponseTimeEvaluation(result.responseTimeMs).isFailing ? 'slow' : ''}`}
                        d="M 0,15 L 20,15 L 25,5 L 30,25 L 35,15 L 55,15 L 60,5 L 65,25 L 70,15 L 100,15"
                      />
                    </svg>
                  </div>
                  <div className="telemetry-card-footer">
                    <span>LATENCY_RATING: </span>
                    <span style={{ fontFamily: 'var(--font-display)', fontWeight: 600 }}>
                      {getResponseTimeEvaluation(result.responseTimeMs).desc}
                    </span>
                  </div>
                </div>

                {/* Performance stats progress indicators */}
                <div className="telemetry-card span-column" style={{ minHeight: 'auto' }}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">Anatomical Stats Summary</span>
                    <FileCode size={18} className="telemetry-icon-box" />
                  </div>
                  
                  <div style={{ marginTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.8rem' }}>
                    
                    {/* HTML size */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontFamily: 'var(--font-display)', marginBottom: '0.25rem' }}>
                        <span>HTML Size</span>
                        <span>{result.htmlSizeKb} KB</span>
                      </div>
                      <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: 'var(--health-cyan)', width: `${Math.min(100, result.htmlSizeKb / 5)}%` }}></div>
                      </div>
                    </div>

                    {/* Image assets */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontFamily: 'var(--font-display)', marginBottom: '0.25rem' }}>
                        <span>Image Count</span>
                        <span>{result.imageCount} units</span>
                      </div>
                      <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: 'var(--text-secondary)', width: `${Math.min(100, result.imageCount * 2)}%` }}></div>
                      </div>
                    </div>

                    {/* Word counts */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontFamily: 'var(--font-display)', marginBottom: '0.25rem' }}>
                        <span>Word Count</span>
                        <span>{result.wordCount} words</span>
                      </div>
                      <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', background: 'var(--health-cyan)', width: `${Math.min(100, result.wordCount / 10)}%` }}></div>
                      </div>
                    </div>

                    {/* Internal vs external links */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontFamily: 'var(--font-display)', marginBottom: '0.25rem' }}>
                        <span>Links (Internal / External)</span>
                        <span>{result.internalLinkCount} / {result.externalLinkCount}</span>
                      </div>
                      <div style={{ height: '4px', background: 'rgba(255,255,255,0.05)', borderRadius: '2px', overflow: 'hidden', display: 'flex' }}>
                        <div style={{ height: '100%', background: 'var(--health-cyan)', width: `${result.linkCount > 0 ? (result.internalLinkCount / result.linkCount) * 100 : 0}%` }}></div>
                        <div style={{ height: '100%', background: 'var(--text-secondary)', width: `${result.linkCount > 0 ? (result.externalLinkCount / result.linkCount) * 100 : 0}%` }}></div>
                      </div>
                    </div>

                  </div>
                </div>

              </div>

              {/* Column 2: SEO Checklist & AI Summary */}
              <div className="anatomy-section">
                <div className="anatomy-section-title">02. Anatomy Scan & Checklist</div>

                {/* AI Summary Card */}
                <div className="telemetry-card span-column" style={{ borderLeft: result.aiSummary ? '3px solid var(--health-cyan)' : '3px dashed var(--text-secondary)' }}>
                  <div className="telemetry-card-header">
                    <span className="telemetry-label">AI Health Summary</span>
                    <Cpu size={18} className="telemetry-icon-box" />
                  </div>
                  <div className="text-readout-box" style={{ fontSize: '0.9rem', lineHeight: '1.5', minHeight: '3.5rem' }}>
                    {result.aiSummary ? (
                      result.aiSummary
                    ) : (
                      <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic' }}>
                        AI summary unavailable. Key provider credentials missing or response timed out.
                      </span>
                    )}
                  </div>
                  <div className="telemetry-card-footer" style={{ fontSize: '0.75rem' }}>
                    <span>ANALYST: LLM_BONE_CHECK</span>
                  </div>
                </div>

                {/* SEO Checklist table */}
                <div className="telemetry-card span-column" style={{ minHeight: 'auto' }}>
                  <div className="telemetry-card-header" style={{ marginBottom: '0.75rem' }}>
                    <span className="telemetry-label">Structural Checklist Checks</span>
                    <ListTodo size={18} className="telemetry-icon-box" />
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {result.seoChecklist.map((item, idx) => (
                      <div key={idx} style={{ display: 'flex', gap: '0.75rem', alignItems: 'flex-start', borderBottom: '1px solid rgba(255,255,255,0.02)', paddingBottom: '0.5rem' }}>
                        <div style={{ fontFamily: 'var(--font-display)', width: '20px', textAlign: 'center' }}>
                          {getChecklistIcon(item.status)}
                        </div>
                        <div style={{ flex: 1 }}>
                          <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'var(--text-primary)', textTransform: 'uppercase' }}>
                            {item.label}
                          </div>
                          <div style={{ fontSize: '0.775rem', color: 'var(--text-secondary)', marginTop: '0.1rem' }}>
                            {item.detail}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

              </div>

            </div>
          </section>
        )}

        {/* Audit History panel */}
        {history.length > 0 && !loading && (
          <section className="console-panel" style={{ marginTop: '2rem' }}>
            <div className="console-bay-header">
              <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem' }}>
                <History size={14} /> [ RECENT_DIAGNOSTICS_LOG ]
              </span>
              <button onClick={clearHistory} style={{ background: 'none', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--warning-rose)', fontFamily: 'var(--font-display)', fontSize: '0.7rem' }}>
                <Trash2 size={12} /> CLEAR_ALL
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
              {history.map((item, idx) => (
                <div key={idx} onClick={() => { setResult(item); setUrl(item.url); }} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0.75rem 1rem', background: 'rgba(255,255,255,0.01)', border: '1px solid var(--grid-border)', borderRadius: '2px', cursor: 'pointer', transition: 'background-color 0.2s' }} className="history-row-hover">
                  <span style={{ fontFamily: 'var(--font-display)', fontSize: '0.85rem', color: 'var(--health-cyan)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '70%' }}>
                    {item.url}
                  </span>
                  <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center', fontFamily: 'var(--font-display)', fontSize: '0.8rem' }}>
                    <span style={{ color: item.seoScore >= 80 ? 'var(--health-cyan)' : item.seoScore >= 50 ? 'var(--text-primary)' : 'var(--warning-rose)' }}>
                      SCORE: {item.seoScore}
                    </span>
                    <span style={{ color: 'var(--text-secondary)' }}>
                      {item.responseTimeMs}ms
                    </span>
                  </div>
                </div>
              ))}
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
