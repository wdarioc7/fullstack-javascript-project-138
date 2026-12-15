import path from 'node:path';
import { mkdir, writeFile } from 'node:fs/promises';
import axios from 'axios';

const buildFilename = (url) => {
  const { host, pathname } = new URL(url);
  const normalized = `${host}${pathname}`.replace(/[^a-zA-Z0-9]/g, '-');

  return `${normalized}.html`;
};

const pageLoader = (url, outputDir = process.cwd()) => {
  const filename = buildFilename(url);
  const filepath = path.resolve(outputDir, filename);

  return mkdir(outputDir, { recursive: true })
    .then(() => axios.get(url))
    .then(({ data }) => writeFile(filepath, data))
    .then(() => filepath);
};

export default pageLoader;
