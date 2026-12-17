# App Store Privacy 申告メモ — 星継

これは現行ソースを見た時点での**申告案**です。App Store Connect に回答する前に、提出する Archive と全ての SDK / プラグインの実際の挙動を再確認してください。

## 現在の実装からの想定

- アカウント作成・ログイン: なし
- ゲーム進行・設定: WebView のローカルストレージに保存。運営者サーバーには送信しない
- ゲーム通信: 不要。ゲームファイルはアプリ内に同梱
- 広告・解析・クラッシュ分析 SDK: なし
- サポートリンク: ユーザーが選んだ場合に GitHub Issues をシステムブラウザーで開く。ゲームの保存データは付与・送信しない
- Capacitor App プラグイン: アプリの pause / resume ライフサイクル通知に使用

したがって、最終ビルドもこの範囲から変わらなければ、App Privacy は「データを収集しない」が候補です。端末内だけで処理され、外部に送信されない情報と、第三者 SDK の挙動を含めて Apple の定義を確認してから確定してください。

## 提出直前の確認

- [ ] `package.json` / `ios/App/CapApp-SPM/Package.swift` と Archive に含まれる全 SDK を一覧化
- [ ] SDK 提供元のプライバシー情報と Apple privacy manifest (`PrivacyInfo.xcprivacy`) を確認
- [ ] Xcode の Archive / Privacy Report とネットワーク動作を確認
- [ ] 広告・分析・クラッシュ計測・ログインを追加していないことを確認
- [ ] GitHub サポートリンクがユーザー操作時だけ開き、ゲーム記録を含めていないことを確認
- [ ] 宣言を App Store Connect のプライバシーラベルとポリシーの両方に反映

広告 SDK、クラッシュ分析、アカウント、クラウド同期などを将来追加するときは、公開前に本メモ・ポリシー・App Store Connect のプライバシー申告を更新してください。
