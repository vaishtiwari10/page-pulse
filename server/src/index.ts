import express from 'express';
import cors from 'cors';
import axios from 'axios';
import * as cheerio from 'cheerio';
import path from 'path';

const app = express();
const PORT = process.env.PORT || 3001;

// Middlewares
app.use(cors());
app.use(express.json());

// API Endpoint: /api/audit
app.post('/api/audit', async (req, res, next) => {
  const { url } = req.body;

  // 1. Validate the URL
  if (!url || typeof url !== 'string') {
    return res.status(400).json({ error: 'URL query parameter is missing or invalid.' });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(url);
  } catch (err) {
    return res.status(400).json({ error: 'Invalid URL format. Please provide a well-formed absolute URL.' });
  }

  if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
    return res.status(400).json({ error: 'Invalid protocol. URL must start with http:// or https://.' });
  }

  const startTime = Date.now();

  try {
    // 2. Fetch the page with a hard timeout of 8 seconds and max redirects capped at 5
    const response = await axios.get(url, {
      timeout: 8000,
      maxRedirects: 5,
      validateStatus: () => true, // Allows handling error pages (404, 500, etc.) as long as they return HTML
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 PagePulse/1.0',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
      },
    });

    const responseTimeMs = Date.now() - startTime;

    // 3. Confirm response is HTML via Content-Type
    const contentTypeRaw = response.headers['content-type'];
    const contentType = typeof contentTypeRaw === 'string' ? contentTypeRaw : String(contentTypeRaw || '');
    if (!contentType.toLowerCase().includes('text/html') && !contentType.toLowerCase().includes('application/xhtml+xml')) {
      return res.status(422).json({
        error: `The URL did not return an HTML page. Response content-type was: "${contentType || 'unknown'}".`,
      });
    }

    // 4. Parse the HTML and extract audit properties
    const htmlData = response.data;
    if (typeof htmlData !== 'string') {
      return res.status(422).json({
        error: 'Failed to read HTML body from response.',
      });
    }

    const $ = cheerio.load(htmlData);

    // httpStatus
    const httpStatus = response.status;

    // pageTitle
    const pageTitle = $('title').text().trim() || null;

    // metaDescription (case-insensitive check for name="description")
    let metaDescription: string | null = null;
    $('meta').each((_, el) => {
      const name = $(el).attr('name') || '';
      if (name.toLowerCase() === 'description') {
        metaDescription = $(el).attr('content')?.trim() || null;
      }
    });

    // h1Count
    const h1Count = $('h1').length;

    // imagesMissingAlt
    let imagesMissingAlt = 0;
    $('img').each((_, el) => {
      const alt = $(el).attr('alt');
      if (alt === undefined || alt.trim() === '') {
        imagesMissingAlt++;
      }
    });

    // wordCount (approximate - strip script/style/noscript/iframe and count words)
    const bodyClone = $('html').clone();
    bodyClone.find('script, style, noscript, iframe, svg, head').remove();
    const text = bodyClone.text();
    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    const wordCount = words.length;

    // 5. Return JSON report
    return res.json({
      url,
      httpStatus,
      responseTimeMs,
      pageTitle,
      metaDescription,
      h1Count,
      imagesMissingAlt,
      wordCount,
      timestamp: new Date().toISOString(),
    });

  } catch (error: any) {
    // Determine the error and respond appropriately without crashing
    const elapsed = Date.now() - startTime;

    // Axios timeout error
    if (error.code === 'ECONNABORTED' || error.message?.toLowerCase().includes('timeout') || elapsed >= 8000) {
      return res.status(504).json({ error: 'Gateway Timeout: The target website took too long to respond (timeout limit: 8s).' });
    }

    // DNS errors / host lookup failed
    if (error.code === 'ENOTFOUND' || error.code === 'EAI_AGAIN') {
      return res.status(502).json({ error: 'Bad Gateway: The hostname could not be resolved (DNS lookup failed).' });
    }

    // Connection refused
    if (error.code === 'ECONNREFUSED') {
      return res.status(502).json({ error: 'Bad Gateway: Connection refused by target server.' });
    }

    // Redirect limit exceeded
    if (error.message?.toLowerCase().includes('redirect') || error.code === 'ERR_TOO_MANY_REDIRECTS') {
      return res.status(502).json({ error: 'Bad Gateway: Too many redirects (maximum of 5 hops exceeded).' });
    }

    // Any other axios or network errors
    if (error.response) {
      // Axios error with response (though we set validateStatus to true, some cases like network resets might happen)
      return res.status(502).json({ error: `Bad Gateway: Server responded with error status ${error.response.status}.` });
    } else if (error.request) {
      // Axios error with request but no response
      return res.status(502).json({ error: 'Bad Gateway: Failed to establish a connection with the target server.' });
    }

    // Pass unexpected internal code exceptions to the Express global handler
    return next(error);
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

// Express global error-handling middleware (safe, non-leaking)
app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  console.error('Unhandled internal server error:', err);
  res.status(500).json({ error: 'An unexpected internal server error occurred.' });
});

app.listen(PORT, () => {
  console.log(`Page Pulse backend running on port ${PORT}`);
  console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
});
