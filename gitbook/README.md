# CAVEDU Physical AI Playground — GitBook 操作手冊

本目錄為 **CAVEDU Physical AI Playground（共 41 個瀏覽器即時互動實驗）** 的 GitBook 專用教材結構，可直接透過 GitBook Git Sync 同步至 [https://cavedu.gitbook.io/cavedu](https://cavedu.gitbook.io/cavedu)，或單頁複製貼入既有課程章節。

## 如何於 GitBook 中嵌入互動實驗

1. **精簡內嵌模式（`?embed=1`）**：所有實驗頁面皆支援加上 `?embed=1`，會自動隱藏頁首導覽與底部說明，只保留 3D 舞台與右側控制台，並在右下角提供「全螢幕開啟 ↗」按鈕。
2. **GitBook Embed 語法**：
   ```markdown
   {% embed url="https://cavedunissin.github.io/cavedu-physical-ai-playground/microduck.html?embed=1&view=head&vision=semantic" %}
   {% endembed %}
   ```
3. **重新產生全部操作頁**：若新增實驗室，只需執行 `node scripts/build-gitbook.mjs` 即可自動更新 `gitbook/SUMMARY.md` 與全部 `gitbook/labs/*.md`。

## 實驗總覽

- **互動首頁**：[https://cavedunissin.github.io/cavedu-physical-ai-playground/](https://cavedunissin.github.io/cavedu-physical-ai-playground/)
- **CAVEDU GitBook**：[https://cavedu.gitbook.io/cavedu](https://cavedu.gitbook.io/cavedu)
- **實驗總數**：41 個免安裝瀏覽器實驗
