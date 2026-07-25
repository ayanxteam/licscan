# licscan

Reads package manifests (package.json, composer.json, pyproject.toml text blocks) and reports the declared license field. A deny list turns matching entries into non-zero exit codes, which keeps copyleft dependencies out of vendored trees.

The scanner never resolves dependencies; it only inspects files already present on disk.

```sh
node --experimental-strip-types src/cli.ts . --deny GPL-3.0
```

Tests: `node --experimental-strip-types --test tests/`
