# Fonts

Self-hosted so that a page view sends no request to a third party.

- `*.woff2` and `fonts.css`: web fonts for the site. Fira Sans (400, 500, 600 and 400 italic; Latin, Latin-extended and Greek subsets) for all text, and JetBrains Mono for code. Files from Fontsource.
- `cv/*.ttf`: static Fira Sans files used by `cv.tex` (XeLaTeX cannot read web-font formats).

Both families are licensed under the SIL Open Font License 1.1, which permits self-hosting and embedding: <https://openfontlicense.org>. The licence text for Fira Sans is in `cv/OFL-FiraSans.txt`.
