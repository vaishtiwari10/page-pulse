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

  // Test 5: Empty/Near-empty Page Check
  it('should audit empty HTML without crashing and report low SEO score', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html' },
      data: ''
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'This looks like an empty site. SEO is critical.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://empty-page.com'
    }, { validateStatus: () => true });

    expect(response.status).to.equal(200);
    expect(response.data).to.have.property('seoScore');
    expect(response.data.seoScore).to.be.lessThan(50);
    expect(response.data.wordCount).to.equal(0);
    
    // Check that title checklist item marks fail
    const titleCheck = response.data.seoChecklist.find((c: any) => c.label === 'Title Tag');
    expect(titleCheck.status).to.equal('fail');
  });

  // Test 6: 404 HTML Response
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

    expect(response.status).to.equal(200); // Audit endpoint resolves with 200 containing status info
    expect(response.data.httpStatus).to.equal(404);
    expect(response.data.pageTitle).to.equal('Not Found');
  });

  // Test 7: Missing Title Tag
  it('should flag title tag as missing in SEO checklist', async () => {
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

  // Test 8: Missing H1 Tag
  it('should flag H1 headings as missing in SEO checklist', async () => {
    axiosGetStub.resolves({
      status: 200,
      headers: { 'content-type': 'text/html' },
      data: '<html><head><title>Healthy Title</title></head><body><h2>Sub heading only</h2></body></html>'
    });

    axiosPostStub.withArgs(sinon.match(/api\.groq\.com/)).resolves({
      data: {
        choices: [{ message: { content: 'No H1 headings were found.' } }]
      }
    });

    const response = await axios.post(`http://localhost:${port}/api/audit`, {
      url: 'https://no-h1.com'
    }, { validateStatus: () => true });

    expect(response.data.h1Count).to.equal(0);
    const h1Check = response.data.seoChecklist.find((c: any) => c.label === 'H1 Header Structure');
    expect(h1Check.status).to.equal('fail');
  });

  // Test 9: Non-2xx status with plain text body treated as success
  it('should successfully parse a non-2xx status code with a plain text body (e.g. 403 Forbidden)', async () => {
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
