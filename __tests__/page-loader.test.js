import { afterEach, beforeEach, describe, expect, it } from "vitest";
import nock from "nock";
import os from "node:os";
import path from "node:path";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import pageLoader from "../index.js";

describe("pageLoader", () => {
  let outputDir;

  beforeEach(async () => {
    outputDir = await mkdtemp(path.join(os.tmpdir(), "page-loader-"));
  });

  afterEach(async () => {
    nock.cleanAll();
    await rm(outputDir, { recursive: true, force: true });
  });

  it("downloads a page and returns the absolute path to the file", async () => {
    const url = "https://codica.la/cursos";
    nock("https://codica.la").get("/cursos").reply(200, "<html><body>Hello</body></html>");

    const filepath = await pageLoader(url, outputDir);

    expect(filepath).toBe(path.join(outputDir, "codica-la-cursos.html"));
    await expect(readFile(filepath, "utf-8")).resolves.toContain("Hello");
  });

  it("downloads images and rewrites image src to local paths", async () => {
    const url = "https://codica.la/cursos";
    const html =
      '<!DOCTYPE html><html lang="es"><head><title>Cursos</title></head><body><img src="/assets/professions/nodejs.png" alt="Node.js"><h3><a href="/professions/nodejs">Programador Node.js</a></h3></body></html>';
    const image = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

    nock("https://codica.la").get("/cursos").reply(200, html);
    nock("https://codica.la").get("/assets/professions/nodejs.png").reply(200, image);

    const filepath = await pageLoader(url, outputDir);
    const savedHtml = await readFile(filepath, "utf-8");
    const savedImage = await readFile(
      path.join(outputDir, "codica-la-cursos_files", "codica-la-assets-professions-nodejs.png"),
    );

    expect(savedHtml).toContain(
      'src="codica-la-cursos_files/codica-la-assets-professions-nodejs.png"',
    );
    expect(savedHtml).toContain('href="/professions/nodejs"');
    expect(savedImage).toEqual(image);
  });

  it("downloads absolute JPG image URLs", async () => {
    const url = "https://codica.la/cursos";
    const html = '<html><body><img src="https://cdn.example.org/img/photo.jpg"></body></html>';
    const image = Buffer.from([255, 216, 255, 217]);

    nock("https://codica.la").get("/cursos").reply(200, html);
    nock("https://cdn.example.org").get("/img/photo.jpg").reply(200, image);

    const filepath = await pageLoader(url, outputDir);
    const savedImage = await readFile(
      path.join(outputDir, "codica-la-cursos_files", "cdn-example-org-img-photo.jpg"),
    );

    expect(await readFile(filepath, "utf-8")).toContain(
      'src="codica-la-cursos_files/cdn-example-org-img-photo.jpg"',
    );
    expect(savedImage).toEqual(image);
  });

  it("uses process.cwd() when outputDir is omitted", async () => {
    const url = "https://example.com/";
    nock("https://example.com").get("/").reply(200, "<html><title>Example</title></html>");

    const filepath = await pageLoader(url);

    expect(filepath).toBe(path.join(process.cwd(), "example-com-.html"));
    await expect(readFile(filepath, "utf-8")).resolves.toContain("Example");
    await rm(filepath);
  });

  it("rejects when the HTTP request fails", async () => {
    nock("https://codica.la").get("/missing").reply(404);
    await expect(pageLoader("https://codica.la/missing", outputDir)).rejects.toThrow();
  });
});
