import dotenv from 'dotenv';
dotenv.config();

// Set test environment
process.env.NODE_ENV = 'test';
process.env.AI_PROVIDER = 'groq';
process.env.GROQ_API_KEY = 'mock_key';

import app from '../src/index';
import axios from 'axios';
import sinon from 'sinon';
import { expect } from 'chai';

describe('PagePulse AI - Backend Audit API Tests', () => {
  let server: any;
  let port: number;
  let axiosGetStub: sinon.SinonStub;
  let axiosPostStub: sinon.SinonStub;

  before((done) => {
    // Start Express server on a random open port
    server = app.listen(0, () => {
      port = server.address().port;
      done();
    });
  });

  after((done) => {
    server.close(done);
  });

  beforeEach(() => {
    axiosGetStub = sinon.stub(axios, 'get');
    axiosPostStub = sinon.stub(axios, 'post');
    axiosPostStub.callThrough();
  });

  afterEach(() => {
    axiosGetStub.restore();
    axiosPostStub.restore();
  });

  // Test 1: Invalid URL
  it('should return 400 Bad Request for an invalid URL format', async () => {
    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'not-a-valid-url'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(400);
    expect(response.data).to.have.property('error');
    expect(response.data.error).to.contain('Invalid URL format');
  });

  // Test 2: Invalid Protocol
  it('should return 400 Bad Request for an unsupported protocol (ftp)', async () => {
    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'ftp://example.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(400);
    expect(response.data.error).to.contain('Invalid protocol');
  });

  // Test 3: Timeout Mock
  it('should return 504 Gateway Timeout when axios request times out', async () => {
    axiosGetStub.rejects({
      code: 'ECONNABORTED',
      message: 'timeout of 8000ms exceeded'
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://slowsite.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(504);
    expect(response.data.error).to.contain('Gateway Timeout');
  });

  // Test 4: Redirect Limit Mock
  it('should return 502 Bad Gateway when redirects exceed limit', async () => {
    axiosGetStub.rejects({
      code: 'ERR_TOO_MANY_REDIRECTS',
      message: 'Max redirects exceeded'
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://redirect-loop.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(502);
    expect(response.data.error).to.contain('Too many redirects');
  });

  // Test 5: Non-HTML Response (JSON)
  it('should return 422 Unprocessable Entity for JSON response content-type', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'application/json; charset=utf-8' },
      data: { key: 'value' }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://example.com/api.json'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(422);
    expect(response.data.error).to.contain('The URL did not return an HTML page');
  });

  // Test 6: Non-HTML Response (PDF)
  it('should return 422 Unprocessable Entity for PDF response content-type', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'application/pdf' },
      data: '%PDF-1.4...'
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://example.com/report.pdf'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(422);
    expect(response.data.error).to.contain('The URL did not return an HTML page');
  });

  // Test 7: Happy Path
  it('should parse a well-formed HTML page and assert all metrics and SEO score details', async () => {
    // Generate a body text containing 260 words
    const wordList = Array(260).fill('word').join(' ');
    const htmlContent = `
      <html>
        <head>
          <title>My Perfect Optimized Website Title Tag here</title>
          <meta name="description" content="This is an optimized and extremely well-written meta description that satisfies the target length rules of 120-160 characters easily.">
          <link rel="icon" href="/favicon.png">
        </head>
        <body>
          <h1>Our Main Header Title</h1>
          <img src="pic1.jpg" alt="alt text here">
          <img src="pic2.jpg">
          <p>${wordList}</p>
          <a href="/internal-route">Internal Link</a>
          <a href="https://externaldomain.com/path">External Link</a>
        </body>
      </html>
    `;

    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      data: htmlContent
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'AI summary response for happy path.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://happy-path-site.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(200);
    expect(response.data.httpStatus).to.equal(200);
    expect(response.data.pageTitle).to.equal('My Perfect Optimized Website Title Tag here');
    expect(response.data.metaDescription).to.equal('This is an optimized and extremely well-written meta description that satisfies the target length rules of 120-160 characters easily.');
    expect(response.data.h1Count).to.equal(1);
    expect(response.data.imagesMissingAlt).to.equal(1);
    expect(response.data.imageCount).to.equal(2);
    expect(response.data.wordCount).to.be.at.least(260);
    expect(response.data.linkCount).to.equal(2);
    expect(response.data.internalLinkCount).to.equal(1);
    expect(response.data.externalLinkCount).to.equal(1);
    expect(response.data.aiSummary).to.equal('AI summary response for happy path.');
    
    // Score Math: 100 base - 4 (penalty for 1 missing image alt) = 96
    expect(response.data.seoScore).to.equal(96);
  });

  // Test 8: Low-scoring Page math verification
  it('should verify that a page missing all major signals receives a score of 10', async () => {
    const htmlContent = `
      <html>
        <body>
          <img src="1.jpg">
          <img src="2.jpg">
          <img src="3.jpg">
          <img src="4.jpg">
          <img src="5.jpg">
          <p>Thin content</p>
        </body>
      </html>
    `;

    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8' },
      data: htmlContent
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'AI summary for poor SEO page.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://poor-seo-site.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(200);
    expect(response.data.pageTitle).to.be.null;
    expect(response.data.metaDescription).to.be.null;
    expect(response.data.h1Count).to.equal(0);
    expect(response.data.imagesMissingAlt).to.equal(5);
    
    // Score Math: Title Fail (0) + Meta Fail (0) + H1 Fail (0) + Missing 5 Alts (20 - 20 = 0) + Word Count Fail (0) + Favicon Fail (0) + Base (10) = 10
    expect(response.data.seoScore).to.equal(10);
  });

  // Test 9: Missing Title
  it('should flag title tag as missing and return null title', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html' },
      data: '<html><body><h1>Page Header</h1></body></html>'
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'No title tag was found.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://no-title.com'
    }, { validateStatus: () => true });

    expect(response.data.pageTitle).to.be.null;
    const titleCheck = response.data.seoChecklist.find((c: any) => c.label === 'Title Tag');
    expect(titleCheck.status).to.equal('fail');
  });

  // Test 10: Missing H1
  it('should flag H1 outline as missing and return 0 count', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html' },
      data: '<html><head><title>Healthy Title</title></head><body><h2>Sub heading</h2></body></html>'
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'No H1 headings.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://no-h1.com'
    }, { validateStatus: () => true });

    expect(response.data.h1Count).to.equal(0);
    const h1Check = response.data.seoChecklist.find((c: any) => c.label === 'H1 Header Structure');
    expect(h1Check.status).to.equal('fail');
  });

  // Test 11: Non-2xx status code HTML success
  it('should successfully parse a 404 page if it returns HTML', async () => {
    axiosGetStub.resolves({
      status: 404,
      headers: { 'content-type': 'text/html' },
      data: '<html><head><title>Not Found</title></head><body><h1>404 Error</h1></body></html>'
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'Site returned a 404 page.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://example.com/not-found'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(200);
    expect(response.data.httpStatus).to.equal(404);
    expect(response.data.pageTitle).to.equal('Not Found');
  });

  // Test 12: Non-2xx status code plain text success
  it('should successfully parse a 403 status code with a plain text body', async () => {
    axiosGetStub.resolves({
      status: 403,
      headers: { 'content-type': 'text/plain; charset=utf-8' },
      data: '403 Forbidden'
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'Request returned 403 status.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://httpstat.us/403'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(200);
    expect(response.data.httpStatus).to.equal(403);
    expect(response.data.wordCount).to.equal(2);
  });
});
