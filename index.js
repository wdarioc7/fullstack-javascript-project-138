import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import axios from "axios";
import * as cheerio from "cheerio";

const sanitize = (value) => value.replace(/[^a-zA-Z0-9]/g, "-");

const buildPageFilename = (url) => {
  const { host, pathname } = new URL(url);
  return `${sanitize(`${host}${pathname}`)}.html`;
};

const buildAssetFilename = (url) => {
  const parsedUrl = new URL(url);
  const extension = path.extname(parsedUrl.pathname).toLowerCase();

  if (![".png", ".jpg", ".jpeg"].includes(extension)) {
    return null;
  }

  const pathnameWithoutExtension = parsedUrl.pathname.slice(0, -extension.length);
  return `${sanitize(`${parsedUrl.host}${pathnameWithoutExtension}`)}${extension}`;
};

const pageLoader = (url, outputDir = process.cwd()) => {
  const pageFilename = buildPageFilename(url);
  const pagePath = path.resolve(outputDir, pageFilename);
  const assetsDirectoryName = `${pageFilename.slice(0, -".html".length)}_files`;
  const assetsPath = path.join(outputDir, assetsDirectoryName);

  return mkdir(outputDir, { recursive: true })
    .then(() => axios.get(url))
    .then(({ data }) => {
      const $ = cheerio.load(data);
      const assets = new Map();

      $("img[src]").each((_, element) => {
        const source = $(element).attr("src");

        try {
          const absoluteUrl = new URL(source, url).href;
          const filename = buildAssetFilename(absoluteUrl);

          if (filename) {
            assets.set(absoluteUrl, filename);
            $(element).attr("src", `${assetsDirectoryName}/${filename}`);
          }
        } catch {
          // Keep invalid image URLs unchanged.
        }
      });

      const downloads = [...assets.entries()].map(([assetUrl, filename]) =>
        axios
          .get(assetUrl, { responseType: "arraybuffer" })
          .then(({ data: imageData }) =>
            mkdir(assetsPath, { recursive: true }).then(() =>
              writeFile(path.join(assetsPath, filename), imageData),
            ),
          ),
      );

      return Promise.all(downloads)
        .then(() => writeFile(pagePath, $.html()))
        .then(() => pagePath);
    });
};

export default pageLoader;
