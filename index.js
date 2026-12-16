import axios from "axios";
import "axios-debug-log";
import * as cheerio from "cheerio";
import createDebug from "debug";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const log = createDebug("page-loader");
const logRequest = createDebug("page-loader:request");
const logAsset = createDebug("page-loader:asset");
const logError = createDebug("page-loader:error");

const sanitize = (value) => value.replace(/[^a-zA-Z0-9]/g, "-");

const buildPageFilename = (url) => {
  const parsedUrl = new URL(url);

  return `${sanitize(`${parsedUrl.host}${parsedUrl.pathname}`)}.html`;
};

const buildAssetFilename = (url) => {
  const parsedUrl = new URL(url);
  const pathname = parsedUrl.pathname;
  const extension = path.posix.extname(pathname);

  const pathnameWithoutExtension = extension ? pathname.slice(0, -extension.length) : pathname;

  const filename = sanitize(`${parsedUrl.host}${pathnameWithoutExtension}`);

  return extension ? `${filename}${extension}` : filename;
};

const isLocalResource = (resourceUrl, pageUrl) => {
  const resourceHost = resourceUrl.hostname.toLowerCase();
  const pageHost = pageUrl.hostname.toLowerCase();

  return resourceHost === pageHost || resourceHost.endsWith(`.${pageHost}`);
};

const pageLoader = (url, outputDir = process.cwd()) => {
  const pageUrl = new URL(url);
  const pageFilename = buildPageFilename(url);
  const pagePath = path.resolve(outputDir, pageFilename);

  const assetsDirectoryName = `${pageFilename.slice(0, -".html".length)}_files`;

  const assetsPath = path.join(outputDir, assetsDirectoryName);

  log("Starting page download");
  log("Page URL: %s", url);
  log("Output directory: %s", path.resolve(outputDir));
  log("Page file: %s", pagePath);

  return mkdir(outputDir, { recursive: true })
    .then(() => {
      logRequest("Requesting page: %s", url);
      return axios.get(url);
    })
    .then(({ data }) => {
      log("Page downloaded successfully: %s", url);

      const $ = cheerio.load(data);
      const assets = new Map();

      const processResource = (element, attribute, onlyLocal = false) => {
        const source = $(element).attr(attribute);

        if (!source) {
          return;
        }

        try {
          const resourceUrl = new URL(source, pageUrl);

          if (!["http:", "https:"].includes(resourceUrl.protocol)) {
            logAsset("Skipping unsupported protocol: %s", source);
            return;
          }

          if (onlyLocal && !isLocalResource(resourceUrl, pageUrl)) {
            logAsset("Skipping external resource: %s", resourceUrl.href);
            return;
          }

          const absoluteUrl = resourceUrl.href;
          const filename = buildAssetFilename(absoluteUrl);

          assets.set(absoluteUrl, filename);

          $(element).attr(attribute, `${assetsDirectoryName}/${filename}`);

          logAsset("Resource queued: %s -> %s", absoluteUrl, filename);
        } catch (error) {
          logError('Invalid resource URL "%s": %s', source, error.message);
        }
      };

      // Download local and external images.
      $("img[src]").each((_, element) => {
        processResource(element, "src");
      });

      // Download local link resources.
      $("link[href]").each((_, element) => {
        processResource(element, "href", true);
      });

      // Download local scripts.
      $("script[src]").each((_, element) => {
        processResource(element, "src", true);
      });

      log("Resources identified: %d", assets.size);

      const downloads = [...assets.entries()].map(([assetUrl, filename]) => {
        logRequest("Requesting resource: %s", assetUrl);

        return axios
          .get(assetUrl, {
            responseType: "arraybuffer",
          })
          .then(({ data: resourceData }) => {
            logAsset("Resource downloaded: %s", assetUrl);

            return mkdir(assetsPath, { recursive: true }).then(() => {
              const assetPath = path.join(assetsPath, filename);

              return writeFile(assetPath, resourceData).then(() => {
                logAsset("Resource saved: %s", assetPath);
              });
            });
          })
          .catch((error) => {
            logError("Failed to download resource %s: %s", assetUrl, error.message);

            throw error;
          });
      });

      return Promise.all(downloads)
        .then(() => {
          log("Saving page HTML: %s", pagePath);
          return writeFile(pagePath, $.html());
        })
        .then(() => {
          log("Page saved successfully: %s", pagePath);
          return pagePath;
        });
    })
    .catch((error) => {
      logError("Page loader failed for %s: %s", url, error.message);
      throw error;
    });
};

export default pageLoader;
