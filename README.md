# Feynman Drawing Board

[日本語](README.ja.md)

Draw Feynman diagrams, learn how to read them, and take them away as LaTeX. Drag vertices, choose particles, and save TikZ-Feynman source from your browser. Everything runs on your own computer, offline.

![The diagram of e⁻ e⁺ → μ⁻ μ⁺ in the editor](docs/screenshot-en.png)

A Feynman diagram is a symbol for one term of the amplitude, the quantity that sets how likely a particle reaction is. It is not a picture of the paths that particles take.

## Start

Download `feynman-drawing-board-v1.0.0.zip` from the [latest release](https://github.com/wtukeigo/feynman-drawing-board/releases/latest), unzip the whole folder, and open one of these:

| | What you need | What you can do |
|---|---|---|
| **Open.html** | A current browser on any computer | Edit, open the 15 examples, calculate, save `.tex` and JSON |
| **Feynman Drawing Board.app** | macOS 14 or later, Apple silicon or Intel | The same. With Node.js and TeX it also makes PDF, PNG and SVG |

The app is not notarized by Apple, so macOS may block it the first time. You do not have to change any security setting: use `Open.html`. Keep it next to the `app` folder.

The language follows your system: Japanese if it is set to Japanese, English otherwise. Change it with **日本語 / English** at the top right. The choice is stored only on your computer. Your diagram, unsaved changes and undo history stay as they are, and titles or labels you typed are never translated.

## First five minutes

Click **First 5 minutes**. It uses e⁺ e⁻ → μ⁺ μ⁻. Every step can be undone, and you can close the panel at any time.

1. Tell external lines from the internal line. External lines are the real particles that come in and go out. The internal line is the exchanged particle, here a virtual photon γ*.
2. Move a vertex and undo it. Does the meaning change?
3. Exchange a Z instead of a photon.
4. Calculate the cross section at 10 GeV (868.545 pb) and at 20 GeV.
5. Save the diagram as `.tex` and find the photon in the source.

## Edit

- **Select / move**: drag a vertex or the end of a line. Drop a vertex on another to join them.
- **Add vertex**, **Add line**: click, or drag from start to end. Lines attach to vertices nearby.
- Click a line or vertex to change its particle, style, shape or label. Choose the category “Custom” to type any name.
- Undo with ⌘Z / Ctrl+Z, redo with ⇧⌘Z / Ctrl+Y, save with ⌘S / Ctrl+S.
- **Save** keeps diagrams on this computer. Use **Save JSON** to move one elsewhere; browser storage is lost when you clear site data.

## Export

`.tex` always works. Compile it wherever LuaLaTeX and [TikZ-Feynman](https://ctan.org/pkg/tikz-feynman) are available.

To make images directly you also need:

| Format | Extra software |
|---|---|
| PDF | Node.js 20 or later, and TeX with LuaLaTeX, `tikz-feynman`, `standalone` and `luatex85` |
| PNG | The above, and one of Poppler, Ghostscript or `sips` (part of macOS) |
| SVG | The above, and one of Poppler, pdf2svg or dvisvgm |

Then open the Mac app, or run this in the folder and open the address it prints:

```bash
node server.mjs
```

The server listens only on your computer (127.0.0.1), and diagrams are never sent anywhere. If something is missing, the app names it, and `.tex` keeps working. The Mac app looks for Node.js in `/opt/homebrew/bin` and `/usr/local/bin`.

## What the calculator covers

| Calculation | Scope and approximation |
|---|---|
| e⁻ e⁺ → μ⁻ μ⁺, τ⁻ τ⁺ | Lowest order (Born approximation), **photon exchange only**, unpolarized, electron mass neglected, α = 1/137.035999084. Without Z exchange the value drifts from reality above a few tens of GeV and must not be used near 91 GeV. |
| Z → charged lepton pair | Lowest-order partial width with sin²θ_W = 0.23122 |
| Vector mediator | e⁻ e⁺ → μ or τ pair through one s-channel particle with pure vector couplings and fixed width that you enter |
| General two-body | Phase space only. You supply the averaged squared amplitude |
| Real scalar φ³, φ⁴ | The expression and symmetry factor of simple diagrams. Loop integrals are not evaluated |

Radiative corrections and detector effects are not included. Values are for learning, not for precision comparison with data. Moving a vertex never changes a result; only the particles and connections matter.

## Build from source

Opening `index.html` in a browser is enough to run it.

```bash
bash tests/run.sh    # Node.js 22 or later, no packages
bash build.sh        # macOS 14 or later with the Xcode Command Line Tools; writes dist/feynman-drawing-board.zip
```

Saved diagrams go to `~/Library/Application Support/Feynman Drawing Board/Diagrams` on macOS and `~/.feynman-drawing-board/diagrams` elsewhere. Set `FEYNMAN_DRAWING_BOARD_DATA` to use another folder. `app/strings.js` holds the text in both languages.

Part of [hep-tools](https://github.com/wtukeigo/hep-tools), three small apps for learning particle physics.

## License

[MIT License](LICENSE). TikZ-Feynman, TeX and the converters are separate programs with their own terms and are not included; see [THIRD_PARTY.md](THIRD_PARTY.md).
