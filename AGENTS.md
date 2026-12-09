# maurice-frank.com

- Ship every change live as it comes: once it is verified, commit to `main` and push. A push to `main` is the deploy. Don't stop at an uncommitted diff or ask before pushing.
- **No fingernail borders. Never.** A border on one side only is allowed solely as a 1px neutral hairline divider (between rows, under a header, between panes). No accent strip, no left or top bar, no coloured or thicker single edge, no one-sided border on anything rounded, no edge that marks hover, selection or the active item. Mark state and emphasis with a fill, a full ring or the text itself. `tools/check-no-fingernails.mjs` enforces it. (pre-commit hook via `prek install`, and `mise run check`)
