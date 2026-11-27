// typescript-fsa は CJS モジュール（exports.default 付き）なので、デフォルトインポートだと
// ビルド時の interop でモジュール名前空間そのものが渡されて動作しない。名前付きインポートを使う。
import { actionCreatorFactory as actionCreateFactory } from 'typescript-fsa';

const creator = actionCreateFactory();

export const actions = {
  updateUser: creator<string>('ACTIONS_UPDATE_USER'),
  updateScreen: creator<string>('ACTIONS_UPDATE_SCREEN'),
};
