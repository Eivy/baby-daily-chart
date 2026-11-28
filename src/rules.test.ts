// @vitest-environment node
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type Firestore,
  getDoc,
  setDoc,
  updateDoc,
} from 'firebase/firestore';

/**
 * セキュリティルールのテスト。Cloud Firestore エミュレーターが必要なので `npm run test:rules` で
 * 実行する(エミュレーターが無い環境では自動的にスキップする)。
 * 検証するルール自体は `firebase emulators:exec` が firestore.rules から読み込む。
 */
const emulatorHost = (globalThis as { process?: { env?: Record<string, string | undefined> } })
  .process?.env?.FIRESTORE_EMULATOR_HOST;
const OWNER = 'owner-uid';
const COOP = 'coop-uid';
const STRANGER = 'stranger-uid';

let testEnv: RulesTestEnvironment;

beforeAll(async () => {
  // GCLOUD_PROJECT と FIRESTORE_EMULATOR_HOST は emulators:exec が Setting する
  testEnv = await initializeTestEnvironment({});

  // ルールを迂回して初期データを作る(所有・共有設定・作り手付きの記録)
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore;
    await setDoc(doc(db, 'Users', OWNER, 'config', 'permitted'), { users: [COOP] });
    await setDoc(doc(db, 'Users', OWNER, 'config', 'PhysBtn'), { b1: 'button-1', a1: 'baby-1' });
    await setDoc(doc(db, 'Users', OWNER, 'baby', 'baby-1'), { Name: 'あかちゃん', Color: '#d32f2f' });
    await setDoc(doc(db, 'Users', OWNER, 'button', 'button-1'), { Name: 'ねんね', IsDuration: false, UseMemo: false, For: 'baby-1' });
    await addDoc(collection(db, 'Users', OWNER, 'timeline'), { Baby: 'あかちゃん', Label: 'ねんね', Memo: '', By: OWNER, Start: new Date(), End: new Date() });
    await addDoc(collection(db, 'Users', COOP, 'timeline'), { Baby: 'あかちゃん', Label: 'ごはん', Memo: '', By: COOP, Start: new Date(), End: new Date() });
  });
});

afterAll(async () => {
  await testEnv?.cleanup();
});

/** サインインしている人のとして Firestore を触る(型だけ firebase SDK に合わせる) */
function asUser(uid: string): Firestore {
  return testEnv.authenticatedContext(uid).firestore() as unknown as Firestore;
}

/** ルールを迂回して記録を作り、文書 ID を返す(作り手 By を確かめるための元データ) */
async function seedHappen(userId: string, happen: Record<string, unknown>): Promise<string> {
  let id = '';
  await testEnv.withSecurityRulesDisabled(async (context) => {
    const ref = await addDoc(collection(context.firestore() as unknown as Firestore, 'Users', userId, 'timeline'), happen);
    id = ref.id;
  });
  return id;
}

/** アプリが記録を追加する呼び出し(作り手 By はサインインしている人自身のはず) */
function addHappen(db: Firestore, userId: string, label: string, by: string) {
  return addDoc(collection(db, 'Users', userId, 'timeline'), {
    Baby: 'あかちゃん',
    Label: label,
    Memo: '',
    By: by,
    Start: new Date(),
    End: new Date(),
  });
}

describe('ユーザーごとの分離(Firestore ルール)', () => {
  it.skipIf(!emulatorHost)('他人のデータは読めない', async () => {
    const db = asUser(STRANGER);
    await assertFails(getDoc(doc(db, 'Users', OWNER, 'baby', 'baby-1')));
    await assertFails(getDoc(doc(db, 'Users', OWNER, 'config', 'permitted')));
    await assertFails(addHappen(db, OWNER, 'のぞき', STRANGER));
  });

  it.skipIf(!emulatorHost)('未サインインでは読めない', async () => {
    const db = testEnv.unauthenticatedContext().firestore() as unknown as Firestore;
    await assertFails(getDoc(doc(db, 'Users', OWNER, 'baby', 'baby-1')));
  });

  it.skipIf(!emulatorHost)('共有設定が無い人のデータは他人が読めない', async () => {
    // COOP は permitted を置いていない
    const db = asUser(STRANGER);
    await assertFails(getDoc(doc(db, 'Users', COOP, 'timeline', 'any')));
    await assertFails(addHappen(db, COOP, 'のぞき', STRANGER));
  });

  it.skipIf(!emulatorHost)('共有設定が無い人でも自分のデータは読める', async () => {
    const snapshot = await assertSucceeds(getDoc(doc(asUser(COOP), 'Users', COOP, 'timeline', 'not-seeded')));
    expect(snapshot.exists()).toBe(false);
  });

  it.skipIf(!emulatorHost)('共有メンバーは所有者の設定と記録を読める', async () => {
    const db = asUser(COOP);
    await assertSucceeds(getDoc(doc(db, 'Users', OWNER, 'config', 'permitted')));
    await assertSucceeds(getDoc(doc(db, 'Users', OWNER, 'baby', 'baby-1')));
    await assertSucceeds(getDoc(doc(db, 'Users', OWNER, 'button', 'button-1')));
  });

  it.skipIf(!emulatorHost)('共有メンバーは記録を追加できる(作り手は自分)', async () => {
    await assertSucceeds(addHappen(asUser(COOP), OWNER, 'おやつ', COOP));
  });

  it.skipIf(!emulatorHost)('作り手(By)を他人になりすまして追加できない', async () => {
    const db = asUser(COOP);
    await assertFails(addHappen(db, OWNER, 'うそ', OWNER));
    await assertFails(addDoc(collection(db, 'Users', OWNER, 'timeline'), {
      Baby: 'あかちゃん',
      Label: 'By なし',
      Memo: '',
      Start: new Date(),
      End: new Date(),
    }));
  });

  it.skipIf(!emulatorHost)('設定・赤ちゃん・ボタンは所有者だけが変われる', async () => {
    const coop = asUser(COOP);
    // 共有メンバーが permitted を書き換えられると、第三者にアクセス権を渡せてしまう
    await assertFails(setDoc(doc(coop, 'Users', OWNER, 'config', 'permitted'), { users: [COOP, STRANGER] }));
    await assertFails(deleteDoc(doc(coop, 'Users', OWNER, 'config', 'permitted')));
    await assertFails(setDoc(doc(coop, 'Users', OWNER, 'config', 'PhysBtn'), { b1: 'button-1' }));
    await assertFails(addDoc(collection(coop, 'Users', OWNER, 'baby'), { Name: 'みそか' }));
    // 赤ちゃんの色も共有メンバーは変えられない
    await assertFails(updateDoc(doc(coop, 'Users', OWNER, 'baby', 'baby-1'), { Color: '#2e7d32' }));
    await assertFails(updateDoc(doc(coop, 'Users', OWNER, 'button', 'button-1'), { Name: 'ねんね' }));
    await assertFails(deleteDoc(doc(coop, 'Users', OWNER, 'button', 'button-1')));

    const owner = asUser(OWNER);
    await assertSucceeds(setDoc(doc(owner, 'Users', OWNER, 'config', 'permitted'), { users: [COOP] }));
    await assertSucceeds(setDoc(doc(owner, 'Users', OWNER, 'baby', 'baby-2'), { Name: 'ふたりんご', Color: '#2e7d32' }));
    await assertSucceeds(addDoc(collection(owner, 'Users', OWNER, 'button'), { Name: 'おふろ', IsDuration: false, UseMemo: false, For: '' }));
  });

  it.skipIf(!emulatorHost)('使わない Users 直下の文書は誰も読み書きできない', async () => {
    const db = asUser(OWNER);
    await assertFails(getDoc(doc(db, 'Users', OWNER)));
    await assertFails(setDoc(doc(db, 'Users', OWNER), { note: 'after change' }));
  });

  it.skipIf(!emulatorHost)('記録の更新は所有者・共有メンバーともに行える', async () => {
    const id = await seedHappen(OWNER, { Baby: 'あかちゃん', Label: 'ねんね', Memo: '', By: OWNER, Start: new Date(), End: '-' });
    const coop = asUser(COOP);
    await assertSucceeds(updateDoc(doc(coop, 'Users', OWNER, 'timeline', id), { End: new Date() }));
    await assertSucceeds(updateDoc(doc(coop, 'Users', OWNER, 'timeline', id), { Memo: 'メモを追加' }));
  });

  it.skipIf(!emulatorHost)('By を導入する前の記録も更新できる', async () => {
    const id = await seedHappen(OWNER, { Baby: 'あかちゃん', Label: 'あるき', Start: new Date(), End: '-' });
    await assertSucceeds(updateDoc(doc(asUser(COOP), 'Users', OWNER, 'timeline', id), { End: new Date() }));
  });

  it.skipIf(!emulatorHost)('作り手と未知の字段は更新で書き換えられない', async () => {
    const id = await seedHappen(OWNER, { Baby: 'あかちゃん', Label: 'ねんね', Memo: '', By: OWNER, Start: new Date(), End: new Date() });
    const coop = asUser(COOP);
    await assertFails(updateDoc(doc(coop, 'Users', OWNER, 'timeline', id), { By: COOP }));
    await assertFails(setDoc(doc(coop, 'Users', OWNER, 'timeline', id), { Baby: 'あかちゃん', Admin: true }));
  });

  it.skipIf(!emulatorHost)('他人の作った記録を消せるのは所有者だけ', async () => {
    const byOwner = await seedHappen(OWNER, { Baby: 'あかちゃん', Label: 'せんたく', Memo: '', By: OWNER, Start: new Date(), End: new Date() });
    const byCoop = await seedHappen(OWNER, { Baby: 'あかちゃん', Label: 'ほん', Memo: '', By: COOP, Start: new Date(), End: new Date() });
    const inOwnsTree = await seedHappen(COOP, { Baby: 'あかちゃん', Label: 'おふろ', Memo: '', By: COOP, Start: new Date(), End: new Date() });

    const coop = asUser(COOP);
    await assertFails(deleteDoc(doc(coop, 'Users', OWNER, 'timeline', byOwner)));
    // 自分の作った記録は共有先でも消せる
    await assertSucceeds(deleteDoc(doc(coop, 'Users', OWNER, 'timeline', byCoop)));
    await assertSucceeds(deleteDoc(doc(coop, 'Users', COOP, 'timeline', inOwnsTree)));

    // 所有者はだれの記録も消せる
    const owner = asUser(OWNER);
    await assertSucceeds(deleteDoc(doc(owner, 'Users', OWNER, 'timeline', byCoop)));
    // ただし他人のツリーの記録には触れない
    await assertFails(deleteDoc(doc(owner, 'Users', COOP, 'timeline', inOwnsTree)));
  });

  it.skipIf(!emulatorHost)('長すぎる名前・メモは拒否する', async () => {
    const db = asUser(OWNER);
    await assertFails(addHappen(db, OWNER, 'あ'.repeat(101), OWNER));
    await assertFails(addDoc(collection(db, 'Users', OWNER, 'timeline'), {
      Baby: 'あかちゃん',
      Label: 'ねんね',
      Memo: 'm'.repeat(1001),
      By: OWNER,
      Start: new Date(),
      End: new Date(),
    }));
  });
});
