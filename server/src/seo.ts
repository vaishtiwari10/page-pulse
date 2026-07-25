import * as cheerio from 'cheerio';

export interface ChecklistItem {
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface AuditMetrics {
  // SEO Score & Checklist
  seoScore: number;
  seoChecklist: ChecklistItem[];
  
  // Performance Stats
  htmlSizeKb: number;
  imageCount: number;
  linkCount: number;
  internalLinkCount: number;
  externalLinkCount: number;
  
  // SEO details
  pageTitle: string | null;
  metaDescription: string | null;
  h1Count: number;
  imagesMissingAlt: number;
  wordCount: number;
  headingsList: string[];
}

/**
 * Parses the HTML contents and evaluates metrics, scoring, and checklist warnings.
 */
export function analyzeSEOAndPerformance(
  htmlData: string,
  responseTimeMs: number,
  targetUrl: string
): AuditMetrics {
  const $ = cheerio.load(htmlData);
  
  // Basic parsing
  const pageTitle = $('title').text().trim() || null;
  
  const descEl = $('meta').filter((_, el) => ($(el).attr('name') || '').toLowerCase() === 'description').first();
  const metaDescription = descEl.attr('content')?.trim() || null;

  const h1Count = $('h1').length;
  const headingsList: string[] = [];
  $('h1, h2').each((_, el) => {
    const text = $(el).text().trim();
    if (text) headingsList.push(text);
  });

  // Alt Accessibility
  let imagesMissingAlt = 0;
  $('img').each((_, el) => {
    const alt = $(el).attr('alt');
    if (alt === undefined || alt.trim() === '') {
      imagesMissingAlt++;
    }
  });

  // Word count (clean content body)
  const bodyClone = $('html').clone();
  bodyClone.find('script, style, noscript, iframe, svg, head').remove();
  const textContent = bodyClone.text();
  const words = textContent.trim().split(/\s+/).filter(w => w.length > 0);
  const wordCount = words.length;

  // Performance calculations
  const htmlSizeKb = Number((Buffer.byteLength(htmlData, 'utf8') / 1024).toFixed(2));
  const imageCount = $('img').length;

  // Internal vs External Links
  let urlHostname = '';
  try {
    urlHostname = new URL(targetUrl).hostname;
  } catch (_) {}

  let internalLinkCount = 0;
  let externalLinkCount = 0;
  $('a').each((_, el) => {
    const href = $(el).attr('href')?.trim();
    if (href) {
      if (href.startsWith('#') || href.startsWith('javascript:') || href.startsWith('mailto:') || href.startsWith('tel:')) {
        return;
      }
      if (href.startsWith('/') || href.startsWith('./') || href.startsWith('../') || (urlHostname && href.includes(urlHostname))) {
        internalLinkCount++;
      } else if (href.startsWith('http://') || href.startsWith('https://')) {
        externalLinkCount++;
      }
    }
  });
  const linkCount = internalLinkCount + externalLinkCount;

  // Favicon Presence
  const hasFavicon = $('link[rel*="icon"]').length > 0;

  // Checklist and Score System
  let score = 100;
  const seoChecklist: ChecklistItem[] = [];

  // 1. Title Tag Check
  if (!pageTitle) {
    score -= 20;
    seoChecklist.push({
      label: 'Title Tag',
      status: 'fail',
      detail: 'No <title> tag found on the page. Search indexers will skip site labeling.'
    });
  } else {
    const len = pageTitle.length;
    if (len < 30 || len > 60) {
      score -= 5;
      seoChecklist.push({
        label: 'Title Tag',
        status: 'warn',
        detail: `Title tag exists but is ${len} characters. Target length: 30-60 characters.`
      });
    } else {
      seoChecklist.push({
        label: 'Title Tag',
        status: 'pass',
        detail: 'Title is active and optimized (30-60 characters).'
      });
    }
  }

  // 2. Meta Description Check
  if (!metaDescription) {
    score -= 20;
    seoChecklist.push({
      label: 'Meta Description',
      status: 'fail',
      detail: 'No meta description found. Search listings will scrape text from arbitrary elements.'
    });
  } else {
    const len = metaDescription.length;
    if (len < 120 || len > 160) {
      score -= 5;
      seoChecklist.push({
        label: 'Meta Description',
        status: 'warn',
        detail: `Meta description exists but is ${len} characters. Target length: 120-160 characters.`
      });
    } else {
      seoChecklist.push({
        label: 'Meta Description',
        status: 'pass',
        detail: 'Meta description is active and optimized (120-160 characters).'
      });
    }
  }

  // 3. Heading 1 Checklist
  if (h1Count === 0) {
    score -= 15;
    seoChecklist.push({
      label: 'H1 Header Structure',
      status: 'fail',
      detail: 'No <h1> heading found. Pages must have a single top-level heading for outline parsing.'
    });
  } else if (h1Count > 1) {
    score -= 5;
    seoChecklist.push({
      label: 'H1 Header Structure',
      status: 'warn',
      detail: `Multiple (${h1Count}) <h1> tags found. Only one <h1> tag is recommended per page.`
    });
  } else {
    seoChecklist.push({
      label: 'H1 Header Structure',
      status: 'pass',
      detail: 'Outline structured correctly with exactly one H1 header.'
    });
  }

  // 4. Image alt descriptors
  if (imageCount > 0 && imagesMissingAlt > 0) {
    const penalty = Math.min(20, imagesMissingAlt * 4);
    score -= penalty;
    seoChecklist.push({
      label: 'Image Alt Tags',
      status: 'fail',
      detail: `${imagesMissingAlt} image(s) lack alt tags, causing accessibility problems for screen readers.`
    });
  } else if (imageCount > 0) {
    seoChecklist.push({
      label: 'Image Alt Tags',
      status: 'pass',
      detail: 'All image assets have alternative text labels.'
    });
  } else {
    seoChecklist.push({
      label: 'Image Alt Tags',
      status: 'pass',
      detail: 'No image elements detected on the page.'
    });
  }

  // 5. Content Volume / Words
  if (wordCount < 250) {
    score -= 10;
    seoChecklist.push({
      label: 'Content Volume',
      status: 'warn',
      detail: `Page contains thin text content (${wordCount} words). Target at least 250 words.`
    });
  } else {
    seoChecklist.push({
      label: 'Content Volume',
      status: 'pass',
      detail: `Healthy volume of indexable body text (${wordCount} words).`
    });
  }

  // 6. Favicon presence
  if (!hasFavicon) {
    score -= 5;
    seoChecklist.push({
      label: 'Favicon Badge',
      status: 'warn',
      detail: 'No shortcut link favicon detected. Add an icon element to represent the page tab.'
    });
  } else {
    seoChecklist.push({
      label: 'Favicon Badge',
      status: 'pass',
      detail: 'Favicon tag exists for tab rendering.'
    });
  }

  // Clamping score between 0 and 100
  const seoScore = Math.max(0, Math.min(100, score));

  return {
    seoScore,
    seoChecklist,
    htmlSizeKb,
    imageCount,
    linkCount,
    internalLinkCount,
    externalLinkCount,
    pageTitle,
    metaDescription,
    h1Count,
    imagesMissingAlt,
    wordCount,
    headingsList
  };
}
