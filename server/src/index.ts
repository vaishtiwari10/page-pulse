import path from 'path';
import dotenv from 'dotenv';
// Load environment variables early (resolving root .env relative to script directory)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config();

import express from 'express';
import cors from 'cors';
import axios from 'axios';

import { generateAISummary } from './ai';
import { auditCache } from './cache';
import { rateLimiter } from './rateLimit';
import { analyzeSEOAndPerformance } from './seo';

/**
 * Consistent response structure returned by the PagePulse audit API.
 */
export interface AuditReport {
  url: string;                    // The target URL audited
  httpStatus: number;             // HTTP status code returned by target server (e.g. 200, 404, 500)
  responseTimeMs: number;         // Total connection and download time in milliseconds
  pageTitle: string | null;       // Page title content
  metaDescription: string | null; // Meta description content
  h1Count: number;                // Number of H1 header tags detected
  imagesMissingAlt: number;       // Number of image tags missing descriptive alt text
  wordCount: number;              // Body text content word count
  seoScore: number;               // Calculated compliance score out of 100
  seoChecklist: any[];            // Checklist breakdown for title, meta, H1, images, volume, favicon
  htmlSizeKb: number;             // Page HTML size footprint in Kilobytes
  imageCount: number;             // Count of <img> elements detected
  linkCount: number;              // Count of navigation links (internal + external)
  internalLinkCount: number;      // Count of internal links
  externalLinkCount: number;      // Count of outbound links
  aiSummary: string | null;       // LLM-generated plain-English page health summary
  timestamp: string;              // ISO-8601 generation date timestamp
}

const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors());
app.use(express.json());

// Helper function to validate URLs
function validateTargetUrl(url: string | undefined): { error?: string; parsedUrl?: URL } {
  if (!url || typeof url !== 'string') {
    return { error: 'URL parameter is missing or invalid.' };
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch (err) {
    return { error: 'Invalid URL format. Please provide a well-formed absolute URL.' };
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return { error: 'Invalid protocol. URL must start with http:// or https://.' };
  }

  return { parsedUrl };
}

// 1. Existing Spec Endpoint (POST /api/audit) updated with new metrics & AI summary
app.post('/api/audit', rateLimiter.limit, async (req, res, next) => {
  const { url } = req.body;
  const validation = validateTargetUrl(url);
  if (validation.error) {
    return res.status(400).json({ error: validation.error });
  }
  const targetUrl = url.trim();

  // Check Cache
  const cachedData = auditCache.get(targetUrl);
  if (cachedData) {
    console.log(`[Cache Hit] Serving audit for: ${targetUrl}`);
    return res.json(cachedData);
  }

  const startTime = Date.now();

  try {
    // Fetch target URL
    const response = await axios.get(targetUrl, {
      timeout: 8000,
      maxRedirects: 5,
      validateStatus: () => true, // Audit pages with 404, 500 etc. as long as HTML
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 PagePulse/1.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
    });

    const responseTimeMs = Date.now() - startTime;

    // Check Content-Type header (bypass validation for error pages like 404/500 to capture their response details)
    const contentTypeRaw = response.headers['content-type'];
    const contentType = typeof contentTypeRaw === 'string' ? contentTypeRaw : String(contentTypeRaw || '');
    const isHtml = contentType.toLowerCase().includes('text/html') || contentType.toLowerCase().includes('application/xhtml+xml');
    const isErrorStatus = response.status >= 300;

    if (!isHtml && !isErrorStatus) {
      return res.status(422).json({
        error: `The URL did not return an HTML page. Response content-type was: "${contentType || 'unknown'}".`,
      });
    }

    const htmlData = typeof response.data === 'string' ? response.data : (typeof response.data === 'object' ? JSON.stringify(response.data) : String(response.data || ''));

    // Run Parser Engine
    const metrics = analyzeSEOAndPerformance(htmlData, responseTimeMs, targetUrl);

    // Call AI Summary Generator (failsafe fallback)
    let aiSummary: string | null = null;
    try {
      aiSummary = await generateAISummary(
        targetUrl,
        metrics.pageTitle,
        metrics.metaDescription,
        metrics.headingsList,
        metrics.wordCount,
        metrics.imagesMissingAlt,
        responseTimeMs
      );
    } catch (aiErr: any) {
      console.warn('AI Summary Generation skipped:', aiErr.message || aiErr);
    }

    const finalReport: AuditReport = {
      url: targetUrl,
      httpStatus: response.status,
      responseTimeMs,
      pageTitle: metrics.pageTitle,
      metaDescription: metrics.metaDescription,
      h1Count: metrics.h1Count,
      imagesMissingAlt: metrics.imagesMissingAlt,
      wordCount: metrics.wordCount,
      // Upgraded properties
      seoScore: metrics.seoScore,
      seoChecklist: metrics.seoChecklist,
      htmlSizeKb: metrics.htmlSizeKb,
      imageCount: metrics.imageCount,
      linkCount: metrics.linkCount,
      internalLinkCount: metrics.internalLinkCount,
      externalLinkCount: metrics.externalLinkCount,
      aiSummary,
      timestamp: new Date().toISOString(),
    };

    // Store in cache
    auditCache.set(targetUrl, finalReport);

    return res.json(finalReport);

  } catch (error: any) {
    const elapsed = Date.now() - startTime;
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout') || elapsed >= 8000) {
      return res.status(504).json({ error: 'Gateway Timeout: The target website took too long to respond (timeout limit: 8s).' });
    }
    if (error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') {
      return res.status(502).json({ error: 'Bad Gateway: The hostname could not be resolved (DNS lookup failed).' });
    }
    if (error.code === 'ECONNREFUSED') {
      return res.status(502).json({ error: 'Bad Gateway: Connection refused by target server.' });
    }
    if (error.message?.toLowerCase().includes('redirect') || error.code === 'ERR_TOO_MANY_REDIRECTS') {
      return res.status(502).json({ error: 'Bad Gateway: Too many redirects (maximum of 5 hops exceeded).' });
    }
    if (error.response) {
      return res.status(502).json({ error: `Bad Gateway: Target request failed (${error.message || error.code || 'unknown'}).` });
    }
    return next(error);
  }
});

// 2. Stream Real-time Diagnostic Progress (GET /api/audit/stream) via Server-Sent Events
app.get('/api/audit/stream', rateLimiter.limit, async (req, res, next) => {
  const { url } = req.query;

  // Set SSE Headers
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  const sendEvent = (status: string, message: string, data?: any) => {
    res.write(`data: ${JSON.stringify({ status, message, data })}\n\n`);
  };

  const validation = validateTargetUrl(url as string);
  if (validation.error) {
    sendEvent('error', validation.error);
    return res.end();
  }

  const targetUrl = (url as string).trim();

  // Check cache hit
  const cachedData = auditCache.get(targetUrl);
  if (cachedData) {
    console.log(`[Cache Hit Stream] serving: ${targetUrl}`);
    sendEvent('fetching', 'System cache found. Fetching bypassed.');
    await new Promise((resolve) => setTimeout(resolve, 150));
    sendEvent('parsing', 'Reading structural data from cache...');
    await new Promise((resolve) => setTimeout(resolve, 150));
    sendEvent('ai', 'Extracting cached AI diagnostics summary...');
    await new Promise((resolve) => setTimeout(resolve, 150));
    sendEvent('complete', 'Diagnostic reports successfully resolved.', cachedData);
    return res.end();
  }

  const startTime = Date.now();

  try {
    // Phase 1: Fetching
    sendEvent('fetching', 'Connecting to target server and checking headers...');

    const response = await axios.get(targetUrl, {
      timeout: 8000,
      maxRedirects: 5,
      validateStatus: () => true,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 PagePulse/1.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
    });

    const responseTimeMs = Date.now() - startTime;

    // Check MIME Type (bypass validation for error pages like 404/500 to capture their response details)
    const contentTypeRaw = response.headers['content-type'];
    const contentType = typeof contentTypeRaw === 'string' ? contentTypeRaw : String(contentTypeRaw || '');
    const isHtml = contentType.toLowerCase().includes('text/html') || contentType.toLowerCase().includes('application/xhtml+xml');
    const isErrorStatus = response.status >= 300;

    if (!isHtml && !isErrorStatus) {
      sendEvent('error', `The URL did not return an HTML page. Response content-type was: "${contentType || 'unknown'}".`);
      return res.end();
    }

    const htmlData = typeof response.data === 'string' ? response.data : (typeof response.data === 'object' ? JSON.stringify(response.data) : String(response.data || ''));

    // Phase 2: Parsing
    sendEvent('parsing', 'HTML document loaded. Parsing structure, ALT attributes, and word count...');
    const metrics = analyzeSEOAndPerformance(htmlData, responseTimeMs, targetUrl);

    // Phase 3: AI Summary
    sendEvent('ai', 'Generating AI summary from SEO markers...');
    let aiSummary: string | null = null;
    try {
      aiSummary = await generateAISummary(
        targetUrl,
        metrics.pageTitle,
        metrics.metaDescription,
        metrics.headingsList,
        metrics.wordCount,
        metrics.imagesMissingAlt,
        responseTimeMs
      );
    } catch (aiErr: any) {
      console.warn('AI Summary Generation skipped:', aiErr.message || aiErr);
    }

    // Phase 4: Complete
    const finalReport: AuditReport = {
      url: targetUrl,
      httpStatus: response.status,
      responseTimeMs,
      pageTitle: metrics.pageTitle,
      metaDescription: metrics.metaDescription,
      h1Count: metrics.h1Count,
      imagesMissingAlt: metrics.imagesMissingAlt,
      wordCount: metrics.wordCount,
      // Upgraded properties
      seoScore: metrics.seoScore,
      seoChecklist: metrics.seoChecklist,
      htmlSizeKb: metrics.htmlSizeKb,
      imageCount: metrics.imageCount,
      linkCount: metrics.linkCount,
      internalLinkCount: metrics.internalLinkCount,
      externalLinkCount: metrics.externalLinkCount,
      aiSummary,
      timestamp: new Date().toISOString(),
    };

    // Save cache
    auditCache.set(targetUrl, finalReport);

    sendEvent('complete', 'Report analysis finalized successfully.', finalReport);
    return res.end();

  } catch (error: any) {
    const elapsed = Date.now() - startTime;
    let errMsg = 'An unexpected error occurred during the diagnostic check.';

    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout') || elapsed >= 8000) {
      errMsg = 'Gateway Timeout: The target website took too long to respond (timeout limit: 8s).';
      res.write(`data: ${JSON.stringify({ status: 'error', message: errMsg, code: 504 })}\n\n`);
    } else if (error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') {
      errMsg = 'Bad Gateway: The hostname could not be resolved (DNS lookup failed).';
      res.write(`data: ${JSON.stringify({ status: 'error', message: errMsg, code: 502 })}\n\n`);
    } else if (error.code === 'ECONNREFUSED') {
      errMsg = 'Bad Gateway: Connection refused by target server.';
      res.write(`data: ${JSON.stringify({ status: 'error', message: errMsg, code: 502 })}\n\n`);
    } else if (error.message?.toLowerCase().includes('redirect') || error.code === 'ERR_TOO_MANY_REDIRECTS') {
      errMsg = 'Bad Gateway: Too many redirects (maximum of 5 hops exceeded).';
      res.write(`data: ${JSON.stringify({ status: 'error', message: errMsg, code: 502 })}\n\n`);
    } else {
      errMsg = `Bad Gateway: Request failed with error code "${error.code || error.message}".`;
      res.write(`data: ${JSON.stringify({ status: 'error', message: errMsg, code: 502 })}\n\n`);
    }
    return res.end();
  }
});

// Serve frontend build in production mode
if (process.env.NODE_ENV === 'production') {
  const clientDistPath = path.join(__dirname, '../../client/dist');
  app.use(express.static(clientDistPath));
  app.get('*', (req, res) => {
    res.sendFile(path.join(clientDistPath, 'index.html'));
  });
}

// Global Express Error Handler
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled internal server error:', err);
  res.status(500).json({ error: 'An unexpected internal server error occurred.' });
});

if (process.env.NODE_ENV !== 'test') {
  app.listen(PORT, () => {
    console.log(`Page Pulse backend running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
  });
}

export default app;
