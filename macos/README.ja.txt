Feynman Drawing Board
=====================

ブラウザで「Open.html」を開くか（OS は問いません）、macOS 14 以降で
「Feynman Drawing Board.app」を開いてください。どちらも通信なしで動きます。

- このフォルダのファイルは一緒に保管してください。
- アプリは Apple の公証を受けていません。macOS が起動を止める場合は
  Open.html を使ってください。
- 「新しい図」を押し、g g > t t~ のような反応式を打つか、作例を開きます。
- 「その他」の「最初の5分」で e+ e- → μ+ μ- を題材に学べます。言語も
  「その他」の「日本語 / English」で変えられます。
- 画像のコピー、PNG・SVG・LaTeX コードに追加の環境は要りません。PDF には
  Node.js 20 以降と TeX（LuaLaTeX、tikz-feynman、standalone、luatex85）が
  必要です。準備ができたら Mac アプリを開くか、このフォルダで
      node server.mjs
  を実行し、表示された 127.0.0.1 のアドレスを開いてください。
- 計算は最低次です。e+ e- → μ+ μ- は光子交換だけを数えるため、91 GeV
  付近では使えません。

MIT License（LICENSE）。ほかのプログラムの条件は THIRD_PARTY.md にあります。
