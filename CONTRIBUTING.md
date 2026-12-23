# Contributing to falsify

falsify combines a reasoning skill, a CLI coach and local arithmetic checks. Explain which claims a change can check and what still needs independent evidence.

## What we welcome

- Protocol distillations backed by published work (paper or established practitioner canon)
- Eval cases that expose a gap the current protocol mishandles — include the expected output and the rubric dimension it covers
- CLI fixes and heuristic improvements with a regression test
- Docs: clearer examples, missing edge cases, translation corrections

## What we don't merge

- New reasoning stages or iron-law changes without eval evidence that they help
- Dependencies added to the zero-dependency CLI core (`bin/falsify-core.mjs`)
- Claims about correctness rates without reproducible methodology

## Development setup

```bash
git clone --branch feature/evidence-gaps https://github.com/263311487-ux/falsify.git
cd falsify
node bin/falsify-skill.mjs --version
npm test
npm run test:package
node bin/falsify-skill.mjs "The cache is definitely the cause"
python3 .github/check_consistency.py   # version + copy consistency
```

The preview uses Node.js 16+ and has no runtime dependencies. Use the version from the command above and the output of `git rev-parse --short HEAD` when reporting an issue. The checks above run without an API key. Live model evaluation with `evals/run_evals.mjs` requires `DEEPSEEK_API_KEY`.

After changing the skill or its reference files, build the portable ZIP with `python scripts/skill_zip.py new-skill.zip` using a fresh output path. Back up and replace `assets/falsify-skill.zip`, then run `python scripts/skill_zip.py --check`. Keep host profiles and chat prompts in `bin/hosts.mjs`. Refresh the offline guide via a separate file with `node tests/hosts-page.mjs --print`. A passing local probe does not establish how a host invokes the tools.

For [sequence discovery](docs/discover/README.md), include a competing continuation, a failed control and fresh data after a revision. Run `node tests/discover-live.mjs`, `python -B tests/discover-oracle.py` and `lean docs/discover/Prefix.lean` with Lean 4.24.0. Use `node tests/discover-page.mjs --print` with a separate output file to refresh the offline page. Keep the [frozen runs](evals/discovery/README.md) reproducible when changing the solver. Archive the original solver and point its replay at that copy before benchmarking a successor on new cases.

For [exploration](docs/explore/README.md), preserve both records when two worlds are indistinguishable. Add a failing case, a valid control and the result of removing a decisive source. Check `node tests/explore-live.mjs`, `python -B tests/explore-oracle.py` and `lean docs/explore/Boundary.lean` with Lean 4.24.0. Refresh the embedded page from `node tests/explore-page.mjs --print` via a separate file. Test in an existing Chromium + Playwright environment with `node tests/explore-offline.cjs`. Keep original [paired pilot](evals/exploration/results.md) inputs and answers frozen.

Run `npm run eval:trial` for the [90 public questions](docs/trial/README.md). Use `python -B tests/trial-oracle.py` to check the arithmetic and scope labels. For a fresh trial, preserve the original seal separately, give each reviewer only the questions and keep the first outcome for each batch. Refresh the trial page with `node tests/trial-page.mjs --print` after refreshing the scanner page. Check it with `node tests/trial-offline.cjs` using an existing Playwright and Chromium installation.

Run `npm run eval:mutate` to [test the controls against deliberate faults](docs/audit/mutations.md). Compare the original plan at `--steps 0` with the revised plan at `--steps 0` before claiming a gain. Use `python -B tests/mutation-oracle.py` to derive the expected answers separately. Do not count a crash or deferral as exposure of a fault.

Run `npm run eval:audit` to [challenge the checkers](docs/audit/README.md). Cross-check the labels with `python -B tests/audit-oracle.py`. Try breaking the controls with a trivial rule. Pair a known error with a similar valid case, pin the reason for a deferral where possible, and preserve the original failure. Record the first result on fresh examples separately from later replays. Keep expected outcomes out of the checker inputs. To refresh the offline audit, inspect `node tests/audit-page.mjs --print` in a separate file. With Playwright and Chromium installed run `node tests/audit-offline.cjs`.

For two-period prose run `npm run eval:review`, `python tests/review-oracle.py` and, with Playwright and Chromium installed, `node tests/review-offline.cjs`. Inspect `node tests/review-page.mjs --print` in a separate file when refreshing the standalone page. All four published collections are now regression sets. Keep the original labels and document corrections in `docs/review/errata.json`. Generate and freeze a fresh set before reporting another blind estimate.

For [annual financial sentences](docs/finance/sentences.md#reproduce), run `npm run eval:sentences`, `python tests/sentence-oracle.py` and `python tests/table-oracle.py`. Preserve source excerpts, locations, reference labels and first outcomes. Count missed comparisons separately from cases where rounding prevents a decision. The offline review tests above cover the optional table inputs.

For relative changes, run `python tests/change-oracle.py` and `npm run eval:finance`. To rebuild the selection from pinned sources see [the replay instructions](docs/finance/README.md#reproduce). Check the embedded arithmetic with `node tests/change-page.mjs`. The `--print` option prints a refreshed HTML file for review. With Playwright and Chromium installed, run `node tests/change-offline.cjs` for both languages at two widths.

For editor changes, run `node tests/editor-offline.cjs` when Playwright and its Chromium browser are available locally. The optional test opens the local HTML file offline at mobile and desktop widths. It exercises failed and overlapping imports, switching drafts and recovery. `npm test` also checks that the editor embeds the same scanner as the CLI. To refresh that copy after a scanner change, inspect the output of `node tests/scan-page.mjs --print` in a separate file before replacing the page.

## Pull request checklist

- [ ] `npm test` passes
- [ ] `python3 .github/check_consistency.py` passes
- [ ] If adding a protocol change: new eval case in `evals/cases.md` with expected behavior
- [ ] If distilling from a new source: cite it in the commit message and in `SKILL.md`
- [ ] Version bump in `package.json` and `SKILL.md` metadata if protocol changes

## Eval case format

Add to `evals/cases.md`. Each case needs: claim text, expected mode, expected stage scores (or routing justification), and source if applicable. See existing cases for the format.
