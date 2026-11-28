import React from 'react';
import { connect } from 'react-redux';
import {
  Button,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControl,
  FormControlLabel,
  IconButton,
  InputLabel,
  NativeSelect,
  TextField,
  Tooltip,
} from '@mui/material';
import { Add, Delete, Settings } from '@mui/icons-material';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './firebase';
import { BABY_COLORS, nextBabyColor, parseColor, swatchColor } from './babyColors';
import { errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

interface LocalState {
  babies: Baby[];
  buttons: ButtonSetting[];
  newBabyName: string;
  addNewCoop: string;
  targetBaby: Baby | undefined;
  targetButton: ButtonSetting | undefined;
  open: boolean;
  uids: string[];
  physbtn: Record<string, string>;
}

class Config extends React.Component<Props, LocalState> {

  babySub: (() => void) | undefined; // unsubscribe
  buttonSub: (() => void) | undefined; // unsubscribe
  permittedSub: (() => void) | undefined; // unsubscribe
  physbtnSub: (() => void) | undefined; // unsubscribe

  constructor(props: Props) {
    super(props);

    this.changedBabyName = this.changedBabyName.bind(this);
    this.addBaby = this.addBaby.bind(this);
    this.updateBabyColor = this.updateBabyColor.bind(this);
    this.addButton = this.addButton.bind(this);
    this.updateButton = this.updateButton.bind(this);
    this.changeNewCoop = this.changeNewCoop.bind(this);

    this.state = {
      babies: [],
      buttons: [],
      newBabyName: '',
      addNewCoop: '',
      targetBaby: undefined,
      targetButton: undefined,
      uids: [],
      open: false,
      physbtn: {},
    };
  }

  componentDidMount() {
    const user = doc(db(), 'Users', this.props.user);
    this.babySub = onSnapshot(collection(user, 'baby'), (snapshot) => {
      const babies: Baby[] = [];
      snapshot.forEach((v) => {
        babies.push(Object.assign(v.data(), { ID: v.id }) as Baby);
      });
      this.setState({ babies: babies });
    });
    this.buttonSub = onSnapshot(collection(user, 'button'), (snapshot) => {
      const buttons: ButtonSetting[] = [];
      snapshot.forEach((v) => {
        buttons.push(Object.assign(v.data(), { ID: v.id }) as ButtonSetting);
      });
      this.setState({ buttons });
    });
    const config = collection(user, 'config');
    this.permittedSub = onSnapshot(doc(config, 'permitted'), (snapshot) => {
      const permitted = snapshot.data()?.users as string[] | undefined;
      this.setState({ uids: permitted ?? [] });
    });
    this.physbtnSub = onSnapshot(doc(config, 'PhysBtn'), (snapshot) => {
      this.setState({ physbtn: snapshot.data() ?? {} });
    });
  }

  componentWillUnmount() {
    if (this.babySub) this.babySub();
    if (this.buttonSub) this.buttonSub();
    if (this.permittedSub) this.permittedSub();
    if (this.physbtnSub) this.physbtnSub();
  }

  changedBabyName(event: React.ChangeEvent<HTMLInputElement>) {
    this.setState({ newBabyName: event.target.value });
  }

  changeNewCoop(event: React.ChangeEvent<HTMLInputElement>) {
    this.setState({ addNewCoop: event.target.value });
  }

  showError(e: unknown) {
    console.error(e);
    alert('失敗しました\n' + errorMessage(e));
  }

  async addBaby() {
    if (this.state.newBabyName === "") return;
    try {
      // まだ使われていない色をそのまま渡す(兄弟と同じ色にならない)
      const color = nextBabyColor(this.state.babies);
      await addDoc(collection(db(), 'Users', this.props.user, 'baby'), { Name: this.state.newBabyName, Color: color.Color });
      this.setState({ newBabyName: '' });
    }
    catch (e) {
      this.showError(e);
    }
  }

  /** 赤ちゃんの色を変える。'' は「自動(名前から決める色)」へ戻す意味 */
  async updateBabyColor(baby: Baby, color: string) {
    try {
      await updateDoc(doc(db(), 'Users', this.props.user, 'baby', baby.ID), { Color: color });
    }
    catch (e) {
      this.showError(e);
    }
  }

  addButton(baby?: string) {
    if (baby) {
      this.setState({ targetButton: { For: baby } as ButtonSetting });
    } else {
      this.setState({ targetButton: {} as ButtonSetting });
    }
    this.setState({ open: true });
  }

  async updateButton() {
    const button = this.state.targetButton;
    if (!button) {
      this.setState({ open: false });
      return;
    }
    try {
      if (button.ID) {
        await setDoc(doc(db(), 'Users', this.props.user, 'button', button.ID), button);
      } else {
        await addDoc(collection(db(), 'Users', this.props.user, 'button'), button);
      }
      this.setState({ open: false });
    }
    catch (e) {
      this.showError(e);
    }
  }

  async removeBaby(baby: Baby) {
    if (!window.confirm('本当に削除しますか?')) {
      return;
    }
    try {
      const snap = await getDocs(query(collection(db(), 'Users', this.props.user, 'button'), where('For', '==', baby.ID)));
      // 赤ちゃん本体と専用ボタンをまとめて削除する（途中で失敗したら全部取り消し）
      const batch = writeBatch(db());
      batch.delete(doc(db(), 'Users', this.props.user, 'baby', baby.ID));
      snap.docs.forEach((v) => {
        batch.delete(doc(db(), 'Users', this.props.user, 'button', v.id));
      });
      await batch.commit();
    }
    catch (e) {
      this.showError(e);
    }
  }

  async removeButton() {
    const button = this.state.targetButton;
    if (!button) {
      this.setState({ open: false });
      return;
    }
    if (!window.confirm('本当に削除しますか?')) {
      return;
    }
    try {
      await deleteDoc(doc(db(), 'Users', this.props.user, 'button', button.ID));
      this.setState({ open: false });
    }
    catch (e) {
      this.showError(e);
    }
  }

  updateName(name: string) {
    this.state.targetButton!.Name = name;
    this.setState({ targetButton: this.state.targetButton });
  }

  updateDuration(flg: boolean) {
    this.state.targetButton!.IsDuration = flg;
    this.setState({ targetButton: this.state.targetButton });
  }

  updateMemo(flg: boolean) {
    this.state.targetButton!.UseMemo = flg;
    this.setState({ targetButton: this.state.targetButton });
  }

  async permitUser() {
    const uids = Array.from(this.state.uids);
    uids.push(this.state.addNewCoop);
    try {
      await setDoc(doc(db(), 'Users', this.props.user, 'config', 'permitted'), { users: uids });
      this.setState({ addNewCoop: '' });
    }
    catch (e) {
      this.showError(e);
    }
  }

  async removePermitted(uid: string) {
    const uids = Array.from(this.state.uids);
    uids.splice(uids.indexOf(uid), 1);
    try {
      await setDoc(doc(db(), 'Users', this.props.user, 'config', 'permitted'), { users: uids });
    }
    catch (e) {
      this.showError(e);
    }
  }

  async updatePhysbtn(k: number, id: string) {
    const v = { ...this.state.physbtn };
    v["b" + k] = id;
    try {
      await setDoc(doc(db(), 'Users', this.props.user, 'config', 'PhysBtn'), v);
    }
    catch (e) {
      this.showError(e);
    }
  }

  async updatePhysbtnBaby(k: number, id: string) {
    const v = { ...this.state.physbtn };
    v["a" + k] = id;
    try {
      await setDoc(doc(db(), 'Users', this.props.user, 'config', 'PhysBtn'), v);
    }
    catch (e) {
      this.showError(e);
    }
  }

  openDialog(button: ButtonSetting, baby: Baby | undefined) {
    this.setState({ targetButton: button });
    this.setState({ targetBaby: baby });
    this.setState({ open: true });
  }

  render() {
    const babies = this.state.babies.map((baby) => {
      const buttons = this.state.buttons.filter(v => v.For === baby.ID).map((button) => {
        return (
          <Chip key={baby.ID + button.Name} variant="outlined" label={button.Name} onClick={() => this.openDialog(button, baby)} icon={<Settings />} />
        );
      })
      return (
        <div key={baby.ID}>
          <div>
            <span className="baby-color" style={{ backgroundColor: swatchColor(baby.Name, baby.Color) }} aria-hidden="true" />
            {baby.Name}
            <FormControl className="baby-color-select">
              <InputLabel shrink>色</InputLabel>
              <NativeSelect
                value={parseColor(baby.Color) ?? ''}
                onChange={(event) => { this.updateBabyColor(baby, event.target.value as string) }}
                inputProps={{ 'aria-label': `${baby.Name}の色` }}
              >
                <option value="">自動(名前から)</option>
                {BABY_COLORS.map((color) => {
                  return (<option key={color.Color} value={color.Color}>{color.Name}</option>);
                })}
              </NativeSelect>
            </FormControl>
            <Tooltip title={`${baby.Name}を削除`}>
              <IconButton onClick={() => this.removeBaby(baby)}><Delete /></IconButton>
            </Tooltip>
            <Button onClick={() => this.addButton(baby.ID)} color="primary" variant="contained">{`${baby.Name}専用のボタンを追加`}</Button>
            {buttons}
          </div>
        </div>
      );
    })
    return (
      <div>
        <h2>共有</h2>
        <div>
          <div><span>あなたのID:</span> <span>{this.props.user}</span></div>
          <div><span>あなたのページへのリンクは</span> <a href={"/?id=" + this.props.user}>こちら</a></div>
          <TextField id="new_coop" value={this.state.addNewCoop} onChange={this.changeNewCoop} label="共有する人のID" />
          <IconButton onClick={() => this.permitUser()}><Add /></IconButton>
          {
            this.state.uids.map((uid) => {
              return (
                <div key={uid}>
                  <span>{uid}</span>
                  <IconButton onClick={() => this.removePermitted(uid)}><Delete /></IconButton>
                </div>
              );
            })
          }
        </div>
        <h2>赤ちゃん</h2>
        <div>
          <TextField id="new_baby" value={this.state.newBabyName} onChange={this.changedBabyName} label="赤ちゃんの名前" />
          <IconButton onClick={this.addBaby} aria-label="赤ちゃんを追加"><Add /></IconButton>
          {babies}
          <Button onClick={() => this.addButton()} color="primary" variant="contained">全員にボタンを追加</Button>
          {
            this.state.buttons.filter((v) => v.For === undefined || v.For === '').map((button) => {
              return (<Chip key={button.ID} variant="outlined" label={button.Name} onClick={() => this.openDialog(button, undefined)} icon={<Settings />} />);
            })
          }
        </div>
        <h2>物理ボタン</h2>
        <div>
          {
            [1, 2, 3].map((k) => {
              // 未設定設定時は undefined のまま比較する（For: '' のボタンが全スロットに出ないように従来の挙動を維持する）
              const rawBabyID: string | undefined = this.state.physbtn[`a${k}`];
              const babyID = rawBabyID ?? '';
              const buttonID = this.state.physbtn[`b${k}`] ?? '';
              return (
                <div key={k} style={{ margin: "2em 0 2em 0" }}>
                  {k}番
                  <FormControl>
                    <InputLabel>赤ちゃん</InputLabel>
                    <NativeSelect
                      value={babyID}
                      onChange={(e) => { this.updatePhysbtnBaby(k, e.target.value as string) }}
                    >
                      <option value="" aria-label="未設定" />
                      {
                        this.state.babies.map((baby) => {
                          return (<option key={baby.ID} value={baby.ID}>{baby.Name}</option>);
                        })
                      }
                    </NativeSelect>
                  </FormControl>
                  <FormControl>
                    <InputLabel>ボタン</InputLabel>
                    <NativeSelect
                      value={buttonID}
                      onChange={(e) => { this.updatePhysbtn(k, e.target.value as string) }}
                    >
                      <option value="" aria-label="未設定" />
                      {
                        this.state.buttons.filter((button) => button.For === undefined || button.For === rawBabyID).map((button) => {
                          return (<option key={button.ID} value={button.ID}>{button.Name}</option>);
                        })
                      }
                    </NativeSelect>
                  </FormControl>
                </div>
              )
            })
          }
        </div>
        <Dialog open={this.state.open} onClose={() => this.setState({ open: false })}>
          <DialogTitle>
            <TextField id="new_button" value={this.state.targetButton?.Name ?? ''} onChange={(event) => this.updateName(event.target.value)} label="ボタンのラベル" />
          </DialogTitle>
          <DialogContent>
            <FormControlLabel
              label="期間を記録"
              control={<Checkbox id={"is_duration_" + this.state.targetButton?.Name} checked={!!this.state.targetButton?.IsDuration} onChange={(event) => this.updateDuration(event.target.checked)} />}
            />
            <FormControlLabel
              label="追加メモ"
              control={<Checkbox id={"use_memo_" + this.state.targetButton?.Name} checked={!!this.state.targetButton?.UseMemo} onChange={(event) => this.updateMemo(event.target.checked)} />}
            />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => this.updateButton()} variant="contained" color="primary">保存</Button>
            <Button onClick={() => this.setState({ open: false })} variant="contained">キャンセル</Button>
            {this.state.targetButton?.ID &&
              <Button onClick={() => this.removeButton()} variant="contained" color="secondary">削除</Button>
            }
          </DialogActions>
        </Dialog>
      </div>
    );
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Config);
