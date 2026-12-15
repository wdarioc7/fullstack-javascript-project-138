import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';
import nock from 'nock';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import pageLoader from '../index.js';

describe('pageLoader', () => {
  let outputDir;

  beforeEach(async () => {
    outputDir = await mkdtemp(path.join(os.tmpdir(), 'page-loader-'));
  });

  afterEach(async () => {
    nock.cleanAll();
    await rm(outputDir, { recursive: true, force: true });
  });

  it('downloads a page and returns the absolute path to the file', async () => {
    const url = 'https://codica.la/cursos';
    const html = '<html><body>Hello</body></html>';

    nock('https://codica.la').get('/cursos').reply(200, html);

    const filepath = await pageLoader(url, outputDir);

    expect(filepath).toBe(path.join(outputDir, 'codica-la-cursos.html'));
    await expect(readFile(filepath, 'utf-8')).resolves.toBe(html);
  });

  it('uses process.cwd() when outputDir is not provided', async () => {
    const url = 'https://example.com/';
    const html = '<html><title>Example</title></html>';

    nock('https://example.com').get('/').reply(200, html);

    const filepath = await pageLoader(url);

    expect(filepath).toBe(path.join(process.cwd(), 'example-com-.html'));
    await expect(readFile(filepath, 'utf-8')).resolves.toBe(html);
    await rm(filepath);
  });

  it('rejects when the HTTP request fails', async () => {
    const url = 'https://codica.la/missing';

    nock('https://codica.la').get('/missing').reply(404);

    await expect(pageLoader(url, outputDir)).rejects.toThrow();
  });
});
