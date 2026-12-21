# 「灯」のリワード広告

失敗画面から任意で視聴できる。視聴報酬が付与されたときだけ同じ盤面で復活する。1回の挑戦で3回まで。再プレイは広告なしで、図の最初から始まる。

## 開発

`npm run dev` はWeb版の公式サンプル広告枠を使用する。広告在庫と端末の対応状況により表示できない場合がある。

iOSシミュレータでは次のコマンドでテスト専用の広告ユニットを同期し、XcodeのDebug構成で実行する。Debug構成にはGoogleのサンプルアプリIDが設定されている。

```sh
VITE_IOS_REWARDED_UNIT=ca-app-pub-3940256099942544/1712485313 npm run cap:sync:ios
```

## 本番配信

- Web版はGoogle Ad Managerでリワード広告枠を作成する。GitHub Actionsのリポジトリ変数 `HOSHI_WEB_REWARDED_SLOT` に広告ユニットパスを設定し、GitHub Pagesワークフローを再実行する。
- iOS版はAdMobで星継を登録する。アプリID（区切りが `~`）をXcodeのReleaseビルド設定 `HOSHI_ADMOB_APP_ID` に指定する。リワード広告ユニットID（区切りが `/`）を環境変数 `VITE_IOS_REWARDED_UNIT` に設定して `npm run cap:sync:ios` を実行し、Releaseをアーカイブする。
- AdMobの「プライバシーとメッセージ」で配信地域向けの同意メッセージを設定する。iOS版はUMPの広告リクエスト可否を確認し、非パーソナライズ広告を要求する。Web版は限定広告を要求する。
- 本番用の広告枠が空なら復活ボタンは無効になり、再プレイとホームが利用できる。

[AdMobのiOSリワード広告](https://developers.google.com/admob/ios/rewarded) · [Google Ad ManagerのWebリワード広告](https://developers.google.com/publisher-tag/samples/display-rewarded-ad)
