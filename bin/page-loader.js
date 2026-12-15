#!/usr/bin/env node

import { Command } from "commander";
import pageLoader from "../index.js";

const program = new Command();

program
  .name("page-loader")
  .description("Descarga una página web y la guarda como archivo HTML")
  .argument("<url>", "URL de la página que se va a descargar")
  .option("-o, --output <directory>", "Directorio de salida", process.cwd())
  .showHelpAfterError()
  .action((url, options) => {
    pageLoader(url, options.output)
      .then((filepath) => {
        process.stdout.write(`${filepath}\n`);
      })
      .catch((error) => {
        process.stderr.write(`${error.message}\n`);
        process.exitCode = 1;
      });
  });

program.parse();
