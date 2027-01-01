#!/bin/bash
# All tests. Node.js 22 or later, no packages, no network. Uses a temporary folder for saved diagrams.
# The LaTeX check runs only where LuaLaTeX and TikZ-Feynman are installed.
set -euo pipefail
cd "$(dirname "$0")/.."
node tests/workspace.mjs
node tests/latex.mjs
node tests/check_text.mjs app/i18n.js --text app/strings.js app/lesson.js \
  --code index.html app/{mathtext,particles,model,export-contract,latex-generator,export-client,preview,editor,library,physics,calculator,process,examples,amplitude,panel,workspace,main}.js \
  server.mjs server/compiler.mjs server/library.mjs \
  --swift macos/Strings.swift macos/main.swift macos/Language.swift
