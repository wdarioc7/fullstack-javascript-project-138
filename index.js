import axios from "axios";
import * as cheerio from "cheerio";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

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

  return mkdir(outputDir, { recursive: true })
    .then(() => axios.get(url))
    .then(({ data }) => {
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
            return;
          }

          // Las imágenes mantienen la descarga de recursos externos.
          // Los recursos link y script solo se descargan si son locales.
          if (onlyLocal && !isLocalResource(resourceUrl, pageUrl)) {
            return;
          }

          const absoluteUrl = resourceUrl.href;
          const filename = buildAssetFilename(absoluteUrl);

          assets.set(absoluteUrl, filename);

          $(element).attr(attribute, `${assetsDirectoryName}/${filename}`);
        } catch {
          // Mantener referencias inválidas sin modificaciones.
        }
      };

      // Descargar imágenes locales y externas.
      $("img[src]").each((_, element) => {
        processResource(element, "src");
      });

      // Descargar recursos link del mismo dominio o subdominios.
      $("link[href]").each((_, element) => {
        processResource(element, "href", true);
      });

      // Descargar scripts del mismo dominio o subdominios.
      $("script[src]").each((_, element) => {
        processResource(element, "src", true);
      });

      // Descargar todos los recursos identificados.
      const downloads = [...assets.entries()].map(([assetUrl, filename]) => {
        return axios
          .get(assetUrl, {
            responseType: "arraybuffer",
          })
          .then(({ data: resourceData }) => {
            return mkdir(assetsPath, { recursive: true }).then(() => {
              return writeFile(path.join(assetsPath, filename), resourceData);
            });
          });
      });

      return Promise.all(downloads)
        .then(() => {
          return writeFile(pagePath, $.html());
        })
        .then(() => pagePath);
    });
};

export default pageLoader;
