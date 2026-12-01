# First success / 首次运行

Published 2026-10-09: run `npx falsify-skill@latest "Check this claim"`. npm 0.8.8 does not inherit the new installer protections. The following steps exercise a local checkout and its tarball.

可用 `npx falsify-skill@latest` 直接运行，或按下文从源码 checkout 验证。无需密钥或模型调用。

## Zero-key reproducible evaluation

Run the deterministic protocol logic test (no model, no network, fully reproducible):

```bash
node tests/deterministic-eval.mjs
```

This exercises real protocol logic (red-flag detection, mode routing) in under a second. What it establishes: the coach detects target patterns. What it does NOT establish: that agents follow the protocol or that the protocol improves reasoning.

## Local checkout verification

1. Run locally: node bin/falsify-skill.mjs "The cache is definitely the cause"
2. Build the tarball: npm pack
3. Choose a fresh disposable directory and install the resulting local tarball with npm install --prefix /your/fresh/directory /absolute/path/falsify-skill-<version>.tgz
4. Run /your/fresh/directory/node_modules/.bin/falsify-skill --json "Check this claim"

The coach produces heuristic prompts, not a correctness verdict. Only use --install if you intentionally want to write agent skill directories. To verify entirely within disposable homes, run npm run test:package.
