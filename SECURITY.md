# Security policy

## Report a vulnerability privately

In the repository’s **Security** tab, open **Advisories** and choose **Report a vulnerability**. Describe the affected version or commit, the impact, and how maintainers can reproduce the issue. Remove credentials and private data from any examples. Keep the report in the private advisory while maintainers investigate.

## Threat model

Community-submitted games are untrusted code. The Verify games workflow (`.github/workflows/verify-games.yml` in the source checkout) builds its verifier from the pull request’s base commit and treats the submission checkout as input. It scans submissions for secrets with `gitleaks`. It runs games in a `docker` container with networking disabled, a read-only root filesystem and a read-only staged game mount. The game’s QA directory is writable for evidence. The container drops Linux capabilities and runs as a non-root user. [Verifier implementation](.github/verify-games.mjs)

The verifier checks the informed policy against digests from the trusted base commit and rechecks its captured inputs before use. The submission cannot approve its own changes. Local trust records stay outside CI. [Policy review](harness/README.md#review-local-agent-policies)

Maintainers review submissions by hand and use the verification results and play evidence in that review. [Contributing](CONTRIBUTING.md)
