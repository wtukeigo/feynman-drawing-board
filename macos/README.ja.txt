Feynman Drawing Board
=====================

ブラウザで「Open.html」を開くか（OS は問いません）、macOS 14 以降で
「Feynman Drawing Board.app」を開いてください。どちらも通信なしで動きます。

- このフォルダのファイルは一緒に保管してください。
- アプリは Apple の公証を受けていません。macOS が起動を止める場合は
  Open.html を使ってください。
- 「最初の5分」で e+ e- → μ+ μ- を題材に学べます。言語は右上の
  「日本語 / English」で変えられます。
- .tex の保存に追加の環境は要りません。PDF・PNG・SVG には Node.js 20 以降と
  TeX（LuaLaTeX、tikz-feynman、standalone、luatex85）が必要です。SVG には
  Poppler・pdf2svg・dvisvgm のいずれかも使います。準備ができたら Mac アプリを
  開くか、このフォルダで
      node server.mjs
  を実行し、表示された 127.0.0.1 のアドレスを開いてください。
- 計算は最低次です。e+ e- → μ+ μ- は光子交換だけを数えるため、91 GeV
  付近では使えません。

MIT License（LICENSE）。ほかのプログラムの条件は THIRD_PARTY.md にあります。
