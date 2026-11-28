import React from 'react';
import { connect } from 'react-redux';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Select,
  TextField,
} from '@mui/material';
import { AdapterDateFns } from '@mui/x-date-pickers/AdapterDateFns';
import { DatePicker, DateTimePicker, LocalizationProvider } from '@mui/x-date-pickers';
import { jaJP } from '@mui/x-date-pickers/locales';
import { ja } from 'date-fns/locale';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  type DocumentData,
  getDocs,
  onSnapshot,
  query,
  type QuerySnapshot,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { swatchColor } from './babyColors';
import { errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';
import { timelineWindow, SPAN_DAYS, type TimelineSpan } from './timelineLayout';
import { type SwipeDirection } from './swipe';
import TimelineChart from './TimelineChart';

type Props = State & Actions;

interface LocalState {
  babies: Baby[];
  buttons: ButtonSetting[];
  timeline: Happen[];
  date: Date;
  /** タイムラインの表示範囲(1 日 / 3 日 / 1 週間) */
  span: TimelineSpan;
  datePickerOpen: boolean;
  open: boolean;
  openUpdate: boolean;
  /** 編集中の記録(バーに触れたときだけ作る作業用のコピー) */
  editing: Happen | null;
  targetButton: ButtonSetting | null;
  targetBaby: string;
  memo: string | null;
}

class Timeline extends React.Component<Props, LocalState> {

  babySub: (() => void) | undefined; // unsubscribe
  buttonSub: (() => void) | undefined; // unsubscribe
  timelineSub: (() => void) | undefined; // unsubscribe

  constructor(props: Props) {
    super(props);
    this.datePickerChanged = this.datePickerChanged.bind(this);
    this.spanChanged = this.spanChanged.bind(this);
    this.openDatePicker = this.openDatePicker.bind(this);
    this.closeDatePicker = this.closeDatePicker.bind(this);
    this.closeUpdate = this.closeUpdate.bind(this);
    this.saveHappen = this.saveHappen.bind(this);
    const date = new Date();
    this.state = {
      babies: [],
      buttons: [],
      timeline: [],
      date: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
      span: 'day',
      datePickerOpen: false,
      open: false,
      openUpdate: false,
      editing: null,
      targetButton: null,
      targetBaby: '',
      memo: null,
    };
  }

  componentDidMount() {
    const user = doc(db(), 'Users', this.props.user);
    this.babySub = onSnapshot(collection(user, 'baby'), (snapshot) => {
      const babies: Baby[] = [];
      snapshot.forEach((v) => babies.push(Object.assign(v.data(), { ID: v.id }) as Baby));
      this.setState({ babies });
    });
    this.buttonSub = onSnapshot(collection(user, 'button'), (snapshot) => {
      const buttons: ButtonSetting[] = [];
      snapshot.forEach((v) => buttons.push(Object.assign(v.data(), { ID: v.id }) as ButtonSetting));
      this.setState({ buttons });
    });
    this.updateTimeline();
  }

  componentWillUnmount() {
    if (this.babySub) this.babySub();
    if (this.buttonSub) this.buttonSub();
    if (this.timelineSub) this.timelineSub();
  }

  componentDidUpdate(_prev: Props, state: LocalState) {
    if (state.date !== this.state.date || state.span !== this.state.span) {
      this.updateTimeline();
    }
  }

  toHappen(data: DocumentData, id?: string): Happen {
    return {
      ID: id,
      Baby: data.Baby,
      Label: data.Label,
      Memo: data.Memo,
      By: data.By,
      Start: data.Start.toDate(),
      End: data.End === '-' ? data.End : data.End.toDate(),
    }
  }

  updateTimeline() {
    if (this.timelineSub) this.timelineSub();
    const user = doc(db(), 'Users', this.props.user);
    this.setState({ timeline: [] });
    const view = timelineWindow(this.state.span, this.state.date);
    // 前日から続く記録を取りこぼさないよう、表示範囲より 1 週間ぶん前後を広めに読む
    const day = (from: Date, offset: number) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + offset);
    const before_week = day(view.from, -7);
    const after_week = day(view.to, 7);
    const timelineQuery = query(
      collection(user, 'timeline'),
      where('Start', '>=', before_week),
      where('Start', '<=', after_week),
    );
    this.timelineSub = onSnapshot(timelineQuery, (snapshot) => {
      let timeline: Happen[] = this.state.timeline;
      snapshot.docChanges().forEach((v) => {
        const d = v.doc.data();
        if (!d || d.Start.toDate() >= view.to || (d.End !== '-' && d.End.toDate() < view.from)) {
          return;
        }
        if (v.type === 'added') {
          if (!timeline.find((t) => t.ID === v.doc.id)) {
            const o = this.toHappen(d);
            o.ID = v.doc.id;
            timeline.push(o);
            const map = new Map(timeline.map((d) => [d.ID, d]));
            timeline = Array.from(map.values());
          }
        }
        if (v.type === 'modified') {
          timeline = timeline.filter((t) => t.ID !== v.doc.id);
          const o = this.toHappen(d);
          o.ID = v.doc.id;
          timeline.push(o);
        }
        if (v.type === 'removed') {
          timeline = timeline.filter((t) => t.ID !== v.doc.id);
        }
      });
      this.setState({ timeline });
    });
  }

  showError(e: unknown) {
    console.error(e);
    alert('失敗しました\n' + errorMessage(e));
  }

  async NewHappen(event: React.MouseEvent<HTMLButtonElement>, button: ButtonSetting, baby: string) {
    const target = event.currentTarget;
    // 記録の作り手。ルールは「By == 自分の UID」の記録の作成だけを許可する
    const actor = auth().currentUser?.uid;
    if (!actor) {
      this.showError(new Error('サインインが切れています。もう一度サインインしてください'));
      return;
    }
    target.disabled = true;
    const timeline = collection(db(), 'Users', this.props.user, 'timeline');
    let exist: QuerySnapshot<DocumentData>;
    try {
      exist = await getDocs(query(
        timeline,
        where('Baby', '==', baby),
        where('Label', '==', button.Name),
        where('End', '==', '-'),
      ));
    }
    catch (e) {
      // 読み取りに失敗した場合はボタンを元に戻しておかないと二度と押せなくなる
      target.disabled = false;
      this.showError(e);
      return;
    }
    if (exist.empty && button.UseMemo && !this.state.memo) {
      target.disabled = false;
      this.setState({ targetButton: button, targetBaby: baby, open: true });
      return;
    }
    try {
      if (button.IsDuration) {
        if (exist.empty) {
          await addDoc(timeline, { Baby: baby, Label: button.Name, Memo: this.state.memo ?? '', By: actor, Start: new Date(), End: '-' });
        } else {
          await Promise.all(exist.docs.map((v) => {
            return updateDoc(doc(db(), 'Users', this.props.user, 'timeline', v.id), { End: new Date() });
          }));
        }
      } else {
        // 期間を記録しないボタンは、開始と終了が同じ 1 時点の記録を作る
        const at = new Date();
        await addDoc(timeline, { Baby: baby, Label: button.Name, Memo: this.state.memo ?? '', By: actor, Start: at, End: at });
      }
    }
    catch (e) {
      this.showError(e);
    }
    finally {
      target.disabled = false;
      this.setState({ targetButton: null, targetBaby: '', memo: null, open: false });
    }
  }

  updateMemo(memo: string) {
    this.setState({ memo });
  }

  datePickerChanged(date: Date | null) {
    if (date) {
      this.setState({ date });
    }
  }

  spanChanged(event: { target: { value: unknown } }) {
    this.setState({ span: event.target.value as TimelineSpan });
  }

  // スワイプで前の/次の表示範囲へ移動する(1 日表示は 1 日、3 日表示は 3 日、1 週間表示は 1 週間ぶん)
  swiped(direction: SwipeDirection) {
    const days = SPAN_DAYS[this.state.span] * (direction === 'next' ? 1 : -1);
    const date = this.state.date;
    this.setState({ date: new Date(date.getFullYear(), date.getMonth(), date.getDate() + days) });
  }

  openDatePicker() {
    this.setState({ datePickerOpen: true });
  }

  closeDatePicker() {
    this.setState({ datePickerOpen: false });
  }

  openUpdate(happen: Happen) {
    this.setState({ editing: Object.assign({}, happen), openUpdate: true });
  }

  closeUpdate() {
    this.setState({ openUpdate: false, editing: null });
  }

  updateEdit(propName: 'Start' | 'End' | 'Memo', value: unknown) {
    const editing = this.state.editing;
    if (!editing) {
      return;
    }
    if (value === null || value === undefined) {
      // 日付がクリアされた場合は更新しない
      return;
    }
    const next = Object.assign({}, editing);
    if (propName === 'Memo') {
      next.Memo = value as string;
    } else {
      next[propName] = value as Date;
      // 終了時間を編集しない記録は、開始時間に終了時間も追従させて 1 時点のまま保つ
      if (propName === 'Start' && this.isPointHappen(editing)) {
        next.End = value as Date;
      }
    }
    this.setState({ editing: next });
  }

  async removeHappen(id: string | undefined) {
    if (!id) {
      return;
    }
    if (window.confirm('本当に削除しますか?')) {
      try {
        await deleteDoc(doc(db(), 'Users', this.props.user, 'timeline', id));
        this.closeUpdate();
      }
      catch (e) {
        this.showError(e);
      }
    }
  }

  // 開始時刻だけの記録か(「期間を記録」しないボタンで作った記録)。終了時間は編集しない
  isPointHappen(happen: Happen | null): boolean {
    if (!happen || happen.End === '-') {
      return false;
    }
    // 後から終了時間を設定した記録は、期間として編集できる
    if (happen.End.getTime() > happen.Start.getTime()) {
      return false;
    }
    const babyID = this.state.babies.find((b) => b.Name === happen.Baby)?.ID;
    const button = this.state.buttons.find((v) => v.Name === happen.Label && (v.For === undefined || v.For === '' || v.For === babyID));
    // ボタンを消した記録など、期間を記録したか分からない記録は終了時間を編集できるままにする
    return !!button && !button.IsDuration;
  }

  // 削除できるのは作り手とそのページの所有者だけ(ルールと同じ条件で見せる)
  canDeleteHappen(happen: Happen | null): boolean {
    if (!happen) {
      return false;
    }
    const actor = auth().currentUser?.uid ?? '';
    // By を導入する前の記録は作り手が分からないため、所有者だけにする
    return actor === this.props.user || (happen.By !== undefined && happen.By === actor);
  }

  async saveHappen() {
    const editing = this.state.editing;
    if (!editing || !editing.ID) {
      this.closeUpdate();
      return;
    }
    try {
      await updateDoc(doc(db(), 'Users', this.props.user, 'timeline', editing.ID), {
        Baby: editing.Baby,
        Label: editing.Label,
        Memo: editing.Memo,
        Start: editing.Start,
        End: editing.End,
      });
      this.closeUpdate();
    }
    catch (e) {
      this.showError(e);
    }
  }

  render() {
    const date = this.state.date;
    const editing = this.state.editing;
    return (
      <div className="screen">
        <div id="buttons">
          {
            this.state.babies.map((b: Baby) => {
              return (
                <div key={b.ID}>
                  <span className="baby-color" style={{ backgroundColor: swatchColor(b.Name, b.Color) }} aria-hidden="true" />
                  <span>{b.Name}</span>
                  {
                    this.state.buttons.filter((v) => v.For === undefined || v.For === '' || v.For === b.ID).map((v) => {
                      let color: 'inherit' | 'primary' = 'inherit';
                      if (v.IsDuration && this.state.timeline.filter((t) => t.Baby === b.Name && t.Label === v.Name && t.End === '-').length > 0) {
                        color = 'primary';
                      }
                      return (
                        <Button variant="contained" key={v.ID} color={color} onClick={(event) => this.NewHappen(event, v, b.Name)}>
                          {v.Name}
                        </Button>
                      );
                    })
                  }
                </div>
              )
            })
          }
        </div>
        <hr />
        <LocalizationProvider
          dateAdapter={AdapterDateFns}
          adapterLocale={ja}
          localeText={jaJP.components.MuiLocalizationProvider.defaultProps.localeText}
        >
          <div
            id="date"
            style={{ display: "inline-block", cursor: "pointer" }}
            onClick={() => {
              // カレンダー表示中に内側でクリックした場合に開き直さないようにする
              if (!this.state.datePickerOpen) {
                this.openDatePicker();
              }
            }}
          >
            <DatePicker
              openTo="day"
              format="yyyy/MM/dd"
              value={this.state.date}
              open={this.state.datePickerOpen}
              onOpen={this.openDatePicker}
              onClose={this.closeDatePicker}
              onChange={this.datePickerChanged}
              closeOnSelect
              slotProps={{
                textField: {
                  sx: {
                    cursor: "pointer",
                    "& .MuiPickersSectionList-root": { fontSize: "1.25rem" },
                  },
                },
                actionBar: { actions: [] },
              }}
            />
          </div>
          <Select
            id="timeline-span"
            aria-label="表示範囲"
            value={this.state.span}
            onChange={this.spanChanged}
            size="small"
            sx={{ ml: 1, verticalAlign: 'top' }}
          >
            <MenuItem value="day">1日</MenuItem>
            <MenuItem value="3days">3日</MenuItem>
            <MenuItem value="week">1週間</MenuItem>
          </Select>
          <TimelineChart
            happens={this.state.timeline}
            babies={this.state.babies}
            date={date}
            span={this.state.span}
            onSelect={(happen) => this.openUpdate(happen)}
            onSwipe={(direction) => this.swiped(direction)}
          />
          <Dialog open={this.state.open} onClose={() => this.setState({ open: false })}>
            <DialogTitle>メモ</DialogTitle>
            <DialogContent>
              <TextField id="memo" onChange={(event) => this.updateMemo(event.target.value)} label="追加メモ" />
            </DialogContent>
            <DialogActions>
              <Button onClick={(event) => this.NewHappen(event, this.state.targetButton!, this.state.targetBaby)} variant="contained" color="primary">保存</Button>
              <Button onClick={() => this.setState({ open: false })} variant="contained">キャンセル</Button>
            </DialogActions>
          </Dialog>
          <Dialog open={this.state.openUpdate} onClose={this.closeUpdate}>
            <DialogTitle>{editing ? `${editing.Baby} ${editing.Label}` : '記録'}</DialogTitle>
            <DialogContent>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.75em", minWidth: "14em" }}>
                <DateTimePicker
                  label="開始時間"
                  format="hh:mm a"
                  value={editing?.Start ?? null}
                  onChange={(date: Date | null) => this.updateEdit('Start', date)}
                />
                {editing && editing.End === '-' &&
                  <div>終了時間: 進行中(記録を終了するにはボタンを押してください)</div>
                }
                {editing && editing.End !== '-' && !this.isPointHappen(editing) &&
                  <DateTimePicker
                    label="終了時間"
                    format="hh:mm a"
                    value={editing.End}
                    onChange={(date: Date | null) => this.updateEdit('End', date)}
                  />
                }
                <TextField
                  id="memo_update"
                  label="メモ"
                  value={editing?.Memo ?? ''}
                  onChange={(event) => this.updateEdit('Memo', event.target.value)}
                  multiline
                />
              </div>
            </DialogContent>
            <DialogActions>
              <Button onClick={this.saveHappen} variant="contained" color="primary">保存</Button>
              {this.canDeleteHappen(editing) &&
                <Button onClick={() => this.removeHappen(editing?.ID)} variant="contained" color="secondary">削除</Button>
              }
              <Button onClick={this.closeUpdate} variant="contained">キャンセル</Button>
            </DialogActions>
          </Dialog>
        </LocalizationProvider>
      </div>
    );
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Timeline);
