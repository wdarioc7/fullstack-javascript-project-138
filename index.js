import axios from "axios";
import "axios-debug-log";
import * as cheerio from "cheerio";
import createDebug from "debug";
import Listr from "listr";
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
  const extension = path.posix.extname(parsedUrl.pathname);

  const pathname = extension ? parsedUrl.pathname.slice(0, -extension.length) : parsedUrl.pathname;

  const filename = sanitize(`${parsedUrl.host}${pathname}`);

  return extension ? `${filename}${extension}` : filename;
};

const isLocalResource = (resourceUrl, pageUrl) => {
  const resourceHost = resourceUrl.hostname.toLowerCase();
  const pageHost = pageUrl.hostname.toLowerCase();

  return resourceHost === pageHost || resourceHost.endsWith(`.${pageHost}`);
};

const createError = (message, cause) => {
  const error = new Error(message, { cause });
  error.isPageLoaderError = true;

  return error;
};

const requestResource = (url, config = {}) => {
  logRequest("Requesting: %s", url);

  return axios
    .get(url, config)
    .then((response) => {
      if (response.status !== 200) {
        throw createError(`HTTP ${response.status} while downloading "${url}".`);
      }

      logRequest("Request successful: %s", url);

      return response;
    })
    .catch((error) => {
      if (error.isPageLoaderError) {
        throw error;
      }

      if (error.response) {
        throw createError(`HTTP ${error.response.status} while downloading "${url}".`, error);
      }

      throw createError(`Network error while downloading "${url}": ${error.message}`, error);
    });
};

const saveFile = (filepath, content, description) => {
  return writeFile(filepath, content).catch((error) => {
    throw createError(`Unable to save ${description} at "${filepath}": ${error.message}`, error);
  });
};

const pageLoader = (url, outputDir = process.cwd()) => {
  const pageUrl = new URL(url);
  const pageFilename = buildPageFilename(url);
  const pagePath = path.resolve(outputDir, pageFilename);

  const assetsDirectoryName = `${pageFilename.slice(0, -".html".length)}_files`;
  const assetsPath = path.join(outputDir, assetsDirectoryName);

  log("Starting page download: %s", url);
  log("Output directory: %s", path.resolve(outputDir));

  return mkdir(outputDir, { recursive: true })
    .catch((error) => {
      throw createError(
        `Unable to create output directory "${outputDir}": ${error.message}`,
        error,
      );
    })
    .then(() => requestResource(url))
    .then(({ data }) => {
      log("Page downloaded: %s", url);

      const $ = cheerio.load(data);
      const assets = new Map();

      const processResource = (element, attribute, onlyLocal = false) => {
        const source = $(element).attr(attribute);

        if (!source) return;

        try {
          const resourceUrl = new URL(source, pageUrl);

          if (!["http:", "https:"].includes(resourceUrl.protocol)) {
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

          logAsset("Resource queued: %s", absoluteUrl);
        } catch (error) {
          logError('Invalid resource URL "%s": %s', source, error.message);
        }
      };

      $("img[src]").each((_, element) => {
        processResource(element, "src");
      });

      $("link[href]").each((_, element) => {
        processResource(element, "href", true);
      });

      $("script[src]").each((_, element) => {
        processResource(element, "src", true);
      });

      log("Resources identified: %d", assets.size);

      const tasks = [...assets.entries()].map(([assetUrl, filename]) => ({
        title: `Downloading ${assetUrl}`,

        task: () => {
          return requestResource(assetUrl, {
            responseType: "arraybuffer",
          })
            .then(({ data: resourceData }) => {
              return mkdir(assetsPath, { recursive: true })
                .catch((error) => {
                  throw createError(
                    `Unable to create assets directory "${assetsPath}": ${error.message}`,
                    error,
                  );
                })
                .then(() => {
                  const assetPath = path.join(assetsPath, filename);

                  return saveFile(assetPath, resourceData, `resource "${assetUrl}"`);
                });
            })
            .then(() => {
              logAsset("Resource saved: %s", path.join(assetsPath, filename));
            });
        },
      }));

      const downloadTasks = new Listr(tasks, {
        concurrent: true,
      });

      return downloadTasks
        .run()
        .then(() => {
          log("All resources downloaded successfully");

          return saveFile(pagePath, $.html(), `page "${url}"`);
        })
        .then(() => {
          log("Page saved successfully: %s", pagePath);

          return pagePath;
        });
    })
    .catch((error) => {
      logError("Page loader failed for %s: %s", url, error.message);

      if (error.isPageLoaderError) {
        throw error;
      }

      throw createError(`Unexpected error while processing "${url}": ${error.message}`, error);
    });
};

export default pageLoader;
