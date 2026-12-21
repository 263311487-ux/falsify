# First success / 首次运行

Use `npx falsify-skill@latest "Check this claim"` for the published coach. For this branch run the following checks from a source checkout.

可用 `npx falsify-skill@latest` 直接运行，或按下文从源码 checkout 验证。无需密钥或模型调用。

## Offline checks

Run the deterministic protocol logic test (no model, no network, fully reproducible):

```bash
node tests/deterministic-eval.mjs
npm run eval:check
npm run eval:paired
```

The first command tests the coach. The second validates the 28-case rubric inputs. The third replays saved answers for the 15-task pilot. None of them makes a live model call.

## Local checkout verification

1. Run locally: node bin/falsify-skill.mjs "The cache is definitely the cause"
2. Build the tarball: npm pack
3. Choose a fresh disposable directory and install the resulting local tarball with npm install --prefix /your/fresh/directory /absolute/path/falsify-skill-<version>.tgz
4. Run /your/fresh/directory/node_modules/.bin/falsify-skill --json "Check this claim"

The coach produces heuristic prompts, not a correctness verdict. Only use --install if you intentionally want to write agent skill directories. To verify entirely within disposable homes, run npm run test:package.
