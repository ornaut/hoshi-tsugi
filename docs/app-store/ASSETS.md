# App Store 素材チェックリスト

| 素材 | 要件・用途 | 状態 |
| --- | --- | --- |
| App アイコン | 1024×1024 PNG、透明なし | **作成済み**: `icon-1024.png`。同じ画像を Xcode の `AppIcon.appiconset` に設定 |
| 起動画面 | アプリの配色に合わせた静止画 | **設定済み**: iOS の Splash asset を星継の配色・アイコンに更新 |
| iPhone スクリーンショット | App Store Connect がその時点で要求する iPhone サイズ。実アプリの画面を表示し、透明なし | **未作成**: Mac の Simulator または実機から撮る |
| iPad スクリーンショット | iPad を対応対象にする場合は必要 | 初回は iPhone 専用ターゲットのため対象外。iPad を追加する際に準備 |
| App Preview 動画 | 任意 | 未。TestFlight で確認後に判断 |
| サポートページ | 公開 HTTPS URL と実際に使える問い合わせ先 | GitHub Issues を窓口に決定。リポジトリ設定がまだ無効のため、公開前に有効化が必要 |
| プライバシーポリシー | 公開 HTTPS URL、アプリ内からも閲覧可能 | `public/privacy.html` 更新済み。GitHub Pages へ公開後に確認 |
| 日本語掲載文 | アプリ名、サブタイトル、説明、キーワード、審査メモ | `listing-ja.md` 初稿作成済み |

## スクリーンショット撮影カット案

1. タイトルと「はじめる」画面
2. 指で狙いを引いて放つ場面
3. 珠が星の器に当たり、線がつながる場面
4. 星座が完成した場面と図譜
5. 複数の幾何図・夜の雰囲気が伝わる場面

スクリーンショットは**提出する最終ビルドを iPhone Simulator または実機で起動して撮影**する。記録映像から作った仮素材や別バージョンの UI を掲載しない。現行のサイズと端末区分は [Apple の仕様ページ](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/) で提出時に再確認する。
