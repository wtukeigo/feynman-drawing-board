Feynman Drawing Board
=====================

Open "Open.html" in a browser (any computer), or "Feynman Drawing Board.app" on
macOS 14 or later. Both work offline.

- Keep all files of this folder together.
- The app is not notarized by Apple. If macOS blocks it, use Open.html.
- Click "First 5 minutes" to learn with e+ e- -> mu+ mu-. Change the
  language with the Japanese / English buttons at the top right.
- Saving .tex needs nothing extra. PDF, PNG and SVG need Node.js 20 or later
  and TeX (LuaLaTeX, tikz-feynman, standalone, luatex85). SVG also needs
  Poppler, pdf2svg or dvisvgm. Then use the Mac app, or run
      node server.mjs
  in this folder and open the 127.0.0.1 address it prints.
- Calculations are lowest order. e+ e- -> mu+ mu- counts photon exchange
  only, so do not use it near 91 GeV.

MIT License (LICENSE). Other programs: THIRD_PARTY.md.
