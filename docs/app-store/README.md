# Apple App Store 公開ロードマップ — 星継

更新日: **2026-12-14**

目標: iPhone 版を先行し、TestFlight で確認後に App Store 審査へ提出。公開日は Mac / Xcode と Apple Developer 登録の開始時期が確定してから決める。

## 初回リリース方針（作業用）

| 項目 | 方針 |
| --- | --- |
| アプリ名 | 星継 |
| Bundle ID | `com.ornaut.hoshitsugi`（作成済み。App Store Connect の App ID と完全一致させる） |
| 対象 | iPhone 向け、縦画面。iPad 専用 UI は初回対象外 |
| 最低 iOS | iOS 15（生成された Capacitor 8.7.1 プロジェクトの設定。実機で最終確認） |
| 価格 | 無料（App Store Connect で決定） |
| 広告・解析・IAP | 初回ビルドには入れない。導入する場合はコード、同意、プライバシー申告を先に更新 |
| 保存 | ゲーム進行と設定は端末内。アカウントなし |
| ローカライズ | 日本語を先行。配信地域は App Store Connect で確定 |

## オーナー側の状況（2026-12-14）

- Mac は利用可能。Xcode の導入・バージョンは未確認
- Apple Developer Program は未登録。個人登録の方針（App Store の販売元には法的氏名が表示される）
- GitHub Issues をサポート窓口にする方針。現状リポジトリで無効で、Arena の GitHub 連携から有効化できなかったため、再接続または GitHub 側での手動設定が必要

## 現在までにリポジトリで進めたこと

- [x] Capacitor iOS 8.7.1 を追加し、Swift Package Manager を使う Xcode プロジェクトを生成
- [x] Bundle ID `com.ornaut.hoshitsugi`、表示名「星継」を設定
- [x] 初回は iPhone・縦画面に限定（iPad 向け対応は後続に分離）
- [x] App Store 用 1024×1024 不透明アイコンを作成し、iOS AppIcon に設定
- [x] 起動画面を星継の配色・アイコンに置換
- [x] アプリ内のプライバシー要約を現状（広告・解析なし）に更新し、全文ページを追加
- [x] 問い合わせ先は GitHub Issues に決定し、アプリ内とサポートページに導線を用意
- [ ] GitHub Issues を有効化（現状リポジトリ設定は無効。Arena の GitHub 連携からは設定変更に失敗。再接続または GitHub 側で手動変更が必要）
- [x] 日本語ストア掲載文案と素材チェックリストを作成
- [x] `npm audit` 0 vulnerabilities、Web ビルド成功

> Xcode を含まない Linux 環境のため、iOS のコンパイル、Simulator / 実機確認、署名、App Store Connect へのアップロードは未実施です。

## フェーズと完了条件

### 1. アカウントと公開情報 — オーナー作業

- [ ] Apple Developer Program に登録し、本人／組織確認を完了（年会費は通常 99 USD。現地通貨価格は登録時に確認）
- [ ] App Store の販売元表示を決める。個人登録は法的氏名が表示される。組織名義を使う場合は法人要件・D‑U‑N‑S 等を確認
- [ ] 利用可能な Mac に Xcode を導入・起動確認し、提出時点の Apple SDK 要件を満たすバージョンを選ぶ
- [ ] サポート窓口と連絡先メール、公開地域、価格を決める
- [ ] App Store Connect に新規アプリを作成し、Bundle ID を `com.ornaut.hoshitsugi` に合わせる

### 2. Mac でビルド・署名 — オーナー + 開発

- [ ] リポジトリを同期し、`npm ci` → `npm run cap:sync:ios` を実行
- [ ] Xcode で `ios/App/App.xcodeproj` を開き、Team / Signing を設定
- [ ] iPhone Simulator と実機の両方で起動・画面・音・タッチ操作を確認
- [ ] オフライン起動、進行の保存と復元、アプリ中断／復帰、プライバシー・サポートリンクを確認
- [ ] iPhone のセーフエリア、Dynamic Island、iOS 15 以上の画面サイズを確認
- [ ] Xcode の Archive / Validate を通し、Version / Build 番号を確定

### 3. プライバシーとストア素材 — オーナー + 開発

- [ ] `public/privacy.html` と `public/support.html` を公開し、HTTPS URL を実際に開いて確認（Pages workflow は `main` への push のみ。マージ後に疎通確認）
- [ ] App Store Connect の App Privacy を、最終ビルドと全 SDK を調べて申告（現状は「データを収集しない」想定。提出直前に再確認）
- [ ] App Store Connect の年齢レーティング質問に実際のゲーム内容に沿って回答
- [ ] `listing-ja.md` を確定し、カテゴリ、キーワード、サポート URL、プライバシー URL、価格、配信地域を入力
- [ ] 審査用スクリーンショットを実機または iOS Simulator から撮影。掲載文と実際のアプリ画面を一致させる
- [ ] App Review Guideline 4.2 に備え、独自の Canvas ゲームプレイ、ローカル進行保存、オフライン動作を実機で示す（単なる Web サイトのラッパーではないことが伝わる画面にする）
- [ ] App Review Notes に「ログイン不要・オフラインでプレイ可能・ホームから開始」の案内を記入
- [ ] 提出時に表示される輸出コンプライアンス／暗号化の質問に、実装内容に沿って回答
- [ ] EU などで配信する場合は、App Store Connect の地域別事業者情報・法令関連項目も確認

### 4. TestFlight と品質確認 — オーナー + テスター

- [ ] App Store Connect にビルドをアップロード
- [ ] 内部 TestFlight で起動・クラッシュ・端末サイズを確認
- [ ] 必要なら外部テスターを募り、操作の分かりやすさ、難易度、音量、保存を確認
- [ ] 問題を直した場合は Build 番号を上げ、再アップロードして回帰確認

### 5. App Review と公開 — オーナー

- [ ] App Store Connect の必須項目・契約・年齢レーティング・App Privacy に未完了がないことを確認
- [ ] 審査に提出し、問い合わせやリジェクトがあれば修正して再提出
- [ ] 承認後、手動公開または自動公開を選択
- [ ] 公開ページ、インストール、問い合わせ窓口、プライバシー URL を確認

## 所要期間の目安とブロッカー（2026-12-14 時点）

Mac は利用可能ですが、Xcode の状態と Apple Developer Program（個人）の登録が未完了です。GitHub Issues も有効化待ちです。

| 工程 | 目安 |
| --- | --- |
| Developer Program 登録・確認、Xcode 準備 | 数日〜。本人確認や Apple 側の処理時間は変動し、保証できない |
| iOS ビルド・署名・Simulator / 実機 QA | 1〜3 営業日（重大な不具合がない場合） |
| 素材・App Store Connect 入力・TestFlight の確認 | 3〜7 日程度。TestFlight は品質確認用の推奨工程 |
| App Review | 数日程度を見込むが、審査状況・指摘内容により変動 |

登録がすぐ完了し、初回審査で通れば**最短 1〜2 週間、現実的には 2〜4 週間**を見込むのが安全です。登録の保留、サポート設定、実機不具合、審査での差し戻しがあればさらに延びます。これは計画用の見積もりで、Apple の納期保証ではありません。

2026-12-14 時点では、App Store Connect への提出に Xcode 26 以降 / iOS 26 SDK が必要です。**2027年4月以降に提出する場合は iOS 27 SDK 以降が必要になる予定**なので、その時点の Apple の告知を確認してください。

## Mac で使うコマンド

```bash
npm ci
npm run cap:sync:ios
npm run cap:open:ios
```

Xcode を開く直接パス: `ios/App/App.xcodeproj`。署名証明書や Apple アカウントの秘密情報はリポジトリに保存しないでください。

## 公式情報

- [Apple Developer Program](https://developer.apple.com/programs/)
- [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/)
- [App Store Connect: App Privacy](https://developer.apple.com/help/app-store-connect/manage-app-information/manage-app-privacy/)
- [App Store Connect: Screenshot specifications](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications/)
- [Apple App Store submission news / SDK requirements](https://developer.apple.com/news/?id=k1mtkt1k)
- [Capacitor iOS workflow](https://capacitorjs.com/docs/ios)
