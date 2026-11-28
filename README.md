# BabyDailyChart

Log baby activities and show timeline on firebase hosting.

## 必要環境

- Node.js 20.19 以上（Vite 8 / Vitest 5 の動作要件）
- Firebase プロジェクト（`firebase use <project-id>` で `.firebaserc` に設定しておく）

## Available Scripts

### `npm start`

Firebase Hosting 開発サーバー(http://localhost:5000)と Vite 開発サーバー(http://localhost:5173)を同時に起動します。<br>
`vite.config.ts` の `server.proxy` で `/__` を開発サーバーへ転送するため、アプリは
`/__/firebase/init.json` から Firebase の設定を取得できます。

開発サーバーが `No currently active project` で失敗する場合は `firebase use <project-id>` を実行してください。<br>
その場合でも Vite は起動を続けますが、`/__/firebase/init.json` は取得できないため次節の `.env.local` が必要です。

### `npm run dev`

Vite 開発サーバーのみ起動します。この方法で開発する場合は、次節の `.env.local` に Firebase の設定を書く必要があります。

### `npm run emulator`

Firebase Hosting 開発サーバーのみ起動します。

### `npm run build`

型チェック(`tsc -b`)してから Vite で `build/` にバンドルします。<br>
`firebase.json` の `hosting.public` が `build` になっているため、`firebase deploy --only hosting` でそのまま公開できます。<br>
`build/` にはアプリ本体に加えて `sw.js` と `manifest.json` も出力され、同じデプロイで配信されます。

### `npm run preview`

ビルド済みの成果物をローカルで確認します。

### `npm test` / `npm run test:watch`

Vitest でテストを実行します（`src/*.test.ts(x)`、jsdom 環境）。
`src/rules.test.ts`（セキュリティルールのテスト）は Cloud Firestore エミュレーターが必要なので
スキップされます。

### `npm run test:rules`

`src/rules.test.ts` を Cloud Firestore エミュレーター上で実行します。
`firebase emulators:exec` が `firestore.rules` を読み上げてからルールを検証するため、
**Java 21 以上**（firebase-tools 15 の要件）が必要です。
既定の Java が古い場合は `JAVA_HOME=/opt/homebrew/opt/openjdk@21 npm run test:rules` のように指定します。

### `npm run lint`

ESLint(flat config)で検査します。

## Firebase の設定

本番の Firebase Hosting、および `npm run emulator` を使った開発では、
Firebase Hosting が `/__/firebase/init.json` で設定を配信するためコード側に設定は不要です
(`src/firebase.ts` が自動で読み込みます)。

開発サーバーを起動しない場合は `.env.local` に設定してください:

```
VITE_FIREBASE_API_KEY=...
VITE_FIREBASE_AUTH_DOMAIN=...
VITE_FIREBASE_PROJECT_ID=...
VITE_FIREBASE_STORAGE_BUCKET=...
VITE_FIREBASE_MESSAGING_SENDER_ID=...
VITE_FIREBASE_APP_ID=...
VITE_FIREBASE_MEASUREMENT_ID=...
```

## ユーザーごとの分離と共有

すべてのデータは `Users/{認証 UID}` の下のサブコレクション（`baby`・`button`・`timeline`・`config`）に置き、
`firestore.rules` が所有と共有を区別します。

| 場所 | 所有者 | `config/permitted` に登録された人 | 他人 |
|---|---|---|---|
| `timeline` | 読み書き・削除 | 読み取り・記録の追加・更新、**自分が作った記録だけ**削除 | 読み書き不可 |
| `baby`・`button`・`config`（赤ちゃん・ボタン・共有設定・物理ボタン） | 読み書き | 読み取りのみ | 読み書き不可 |
| `Users/{uid}` 直下 | 読み書き不可(アプリはこの文書を使わない) | 読み書き不可 | 読み書き不可 |

- 共有メンバーが `config/permitted` を書き換えられると第三者にアクセス権を渡せてしまうため、
  設定系は所有者専用です（他人のページを `?id=` で開いた人にはハンバーガーメニューの設定を見せません）。
- 新しい記録は作り手を `By`（認証 UID）に保存し、`By` は後から誰も変更できません。
  `By` を導入する前に作られた記録は作り手が分からないため、削除できるのは所有者だけです。
- `firestore.rules` の変更は `firebase deploy --only firestore:rules` で反映します。
  挙動は `npm run test:rules` で確認します。

## PWA（インストールとオフライン）

`vite-plugin-pwa` が Web App Manifest とサービスワーカー（`sw.js`）をビルド時に生成し、
`build/index.html` に `<link rel="manifest">` を注入します。設定は `vite.config.ts` の `VitePWA()` です。
（`public/manifest.json` は削除し、manifest の内容は `vite.config.ts` の `manifest` オプションで管理します。
配信 URL は `manifestFilename: 'manifest.json'` で従来と同じ `/manifest.json` のままにしています）

- `src/main.tsx` が `virtual:pwa-register` の `registerSW({ immediate: true })` で登録します。
- `registerType: 'autoUpdate'` なので、新しいバージョンの配信は確認なしで再読み込みされます。
- precache 対象: `index.html`、hash 付きの js/css、manifest とアイコン（`logo192.png` / `logo512.png` / `favicon.ico`）。
- オフラインで `/config` のような URL を開いても `navigateFallback: '/index.html'` がアプリを返します。
- Firebase の設定 `/__/firebase/init.json` は `NetworkFirst`（2 秒でタイムアウト）でキャッシュするため、
  オフラインでも `src/firebase.ts` の初期化が通り、Firebase の設定が見つからないエラーになりません。
- Firestore / Authentication の通信はサービスワーカーでキャッシュしません。オフライン時のデータは
  Firestore SDK 自身の IndexedDB キャッシュ（オンラインで一度読めば以降は有効）が使い、
  書き込みは再接続後に送信されます。
- Firestore のキャッシュはサインイン状態から独立して残るため、`src/cache.ts` が「このブラウザで最後に
  使ったアカウント」を控えて、別人が開いたときに描画前に `clearIndexedDbPersistence()` で消します
  （同じ端末で前の人の育児記録がオフラインで見えないようにするため）。サインアウト後は起動し直し、
  その起動でのこの消去が前の人のキャッシュを捨てます。同じ人が開き直したときはキャッシュを残すので
  オフラインで開けます。
- 開発サーバー（`npm run dev` / `npm start`）ではサービスワーカーを生成・登録しません
  （`devOptions.enabled: false`）。サービスワーカー自体を dev で確認したい場合だけ `true` にしてください。

### インストールとオフラインの確認手順

1. `npm run build && npm run preview` で http://localhost:4173 を開く
2. DevTools の Application → Manifest / Service Workers で manifest が読みられ
   `sw.js` が activated になっていることを確認する
3. DevTools の Application → Service Workers で **Offline** を有効化して再読み込みし、
   アプリが表示されることを確認する（表示されるデータはオンライン時に読んだキャッシュです）
4. 実機では `firebase deploy --only hosting` 後に、Chrome の「アプリとしてインストール」
   または iOS の「ホーム画面に追加」で行う（サービスワーカーは https か localhost でしか動きません）

サインイン（Google）はオンラインが必要です。オフラインで使えるのは、すでにサインイン済みで
Firestore がキャッシュしているデータがある場合です。

## 赤ちゃんごとの色

- 赤ちゃんごとにバーの色を `Config` 画面で選べます。色は `Users/{uid}/baby/{id}` の `Color`（`#rrggbb`）に保存し、
  選択肢は `src/babyColors.ts` の `BABY_COLORS`（10 色）。設定画面でもタイムラインと同じ色を見分けるため、
  赤ちゃんの名前としるし（`.baby-color`）に色を出します。
- 赤ちゃんを追加するとき、兄弟がまだ使っていない色を自動でセットします（`nextBabyColor()`）。
  10 色を使い切ったあとはいちばん少ない人から増やすので、並べても同じ色になりにくい。
- タイムラインのバーには色相と彩度だけを渡し、明るさは CSS が light / dark で決めます（次節）。
  色は `Users/{uid}/baby` を購読している `Timeline` 画面が `TimelineChart` に渡します。
- 色を導入する前の赤ちゃん（`Color` が無い）は従来どおり名前から決める色相（`nameHue()`）で描くため、
  既存データの移行は不要です。色をえらび直すまでそのまま色付きで見えます。

## light / dark モード

OS の外観設定(`prefers-color-scheme`)に追従します。切り替えボタンはありません。

- 色は `src/index.css` の CSS 変数にまとめ、`@media (prefers-color-scheme: dark)` で差し替えます
  (地色は MUI の palette と同じ値: light `#fff` / dark `#121212`)。
- MUI の部品(Button・Dialog・TextField・日付ピッカーなど)は `src/App.tsx` の `ThemeProvider` が
  `src/theme.ts` の `useColorScheme()`(OS 設定の変更にも追従)でモードを切り替えて配色します。
- 記録バーの色相と彩度は赤ちゃんの指定色（`baby` の `Color`）から決め、`--bar-hue` / `--bar-saturation` として
  インライン指定します（色を指定していない赤ちゃんは名前から決める色相）。明るさは CSS 側が light / dark で
  決めるため、dark では暗い地色に明るい文字になります。
- モバイルのステータスバー色は `index.html` の `theme-color` を light / dark で分けています。

確認は OS の外観を light / dark に切り替えて行います(`npm run build && npm run preview` でも可)。

## 技術スタック

- Vite 8 / Vitest 5（Create React App から移行）+ vite-plugin-pwa 2
- React 19 / TypeScript 5.9
- MUI v9（`@mui/material`, `@mui/icons-material`）+ `@mui/x-date-pickers`（日付ピッカー）
- Firebase JS SDK 13（modular API）+ Cloud Firestore / Authentication
- Redux 5 / react-redux 9 / typescript-fsa

### サインインについて

FirebaseUI（最終更新 2023、firebase ^9/^10 専用）をやめ、`firebase/auth` を使った自作の画面に置き換えています。

- サインイン方法は Google のみです（メールアドレス+パスワード、アカウント作成、パスワードリセットの画面はありません。Email/Password プロバイダは Firebase コンソールで無効のままにできます）。
- Google サインインはポップアップを使い、ブロックされた場合はリダイレクトへ切り替えます（リダイレクトを使うドメインは Firebase コンソールの「承認済みドメイン」に登録してください）。
- iOS でホーム画面に追加した状態（スタンドアロン表示）ではポップアップが開けないことがあるため、インストールして使う場合はリダイレクトでのサインインも確認してください。
- Firebase のエラーコードは `src/errors.ts` で日本語の案内に変換し、対応していないコードは `コード: 元のメッセージ` 形式で表示します。詳細はコンソールに出力します。
- Analytics の初期化に失敗してもアプリの起動は止まりません。Firebase の設定が取得できない場合のみ起動を中断し、その理由をページに表示します。
