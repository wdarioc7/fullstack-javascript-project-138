# Page Loader

[![hexlet-check](https://github.com/wdarioc7/fullstack-javascript-project-138/actions/workflows/hexlet-check.yml/badge.svg)](https://github.com/wdarioc7/fullstack-javascript-project-138/actions)
[![CI](https://github.com/wdarioc7/fullstack-javascript-project-138/actions/workflows/ci.yml/badge.svg)](https://github.com/wdarioc7/fullstack-javascript-project-138/actions/workflows/ci.yml)

Utilidad de línea de comandos para descargar una página web y sus imágenes, guardándolas localmente y actualizando las rutas de las imágenes en el HTML.

## Instalación

```bash
npm install
npm link
```

## Uso

```bash
page-loader --output /var/tmp https://codica.la/cursos
```

La página se guarda como `codica-la-cursos.html` y sus imágenes en `codica-la-cursos_files/`.

## Biblioteca

```js
import pageLoader from "@hexlet/code";

pageLoader("https://codica.la/cursos", "/var/tmp")
  .then((filepath) => console.log(filepath))
  .catch((error) => console.error(error));
```

## Pruebas y calidad

```bash
npm test
npm run lint
npm run format
npm run format:check
```

## Demo

[![Demo de page-loader](https://asciinema.org/a/dVKok25V5xW2SkjMF4LE8fZOw.svg)](https://asciinema.org/a/dVKok25V5xW2SkjMF4LE8fZOw)
