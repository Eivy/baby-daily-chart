import React from 'react';
import { connect } from 'react-redux';
import Chart from 'react-google-charts';
import {
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
} from '@mui/material';
import { Delete, Edit } from '@mui/icons-material';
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
import { db } from './firebase';
import { errorMessage } from './errors';
import { State } from './states';
import { Actions, mapDispatchToProps, mapStateToProps } from './dispatcher';

type Props = State & Actions;

interface LocalState {
  babies: Baby[];
  buttons: ButtonSetting[];
  timeline: Happen[];
  date: Date;
  datePickerOpen: boolean;
  open: boolean;
  openUpdate: boolean;
  updateID: string;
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
    this.openDatePicker = this.openDatePicker.bind(this);
    this.closeDatePicker = this.closeDatePicker.bind(this);
    const date = new Date();
    this.state = {
      babies: [],
      buttons: [],
      timeline: [],
      date: new Date(date.getFullYear(), date.getMonth(), date.getDate()),
      datePickerOpen: false,
      open: false,
      openUpdate: false,
      updateID: '',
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
    this.updateChart();
  }

  componentWillUnmount() {
    if (this.babySub) this.babySub();
    if (this.buttonSub) this.buttonSub();
    if (this.timelineSub) this.timelineSub();
  }

  componentDidUpdate(_prev: Props, state: LocalState) {
    if (state.date !== this.state.date) {
      this.updateChart();
    }
  }

  toHappen(data: DocumentData, id?: string): Happen {
    return {
      ID: id,
      Baby: data.Baby,
      Label: data.Label,
      Memo: data.Memo,
      Start: data.Start.toDate(),
      End: data.End === '-' ? data.End : data.End.toDate(),
    }
  }

  updateChart() {
    if (this.timelineSub) this.timelineSub();
    const user = doc(db(), 'Users', this.props.user);
    this.setState({ timeline: [] });
    const date = this.state.date;
    const before_week = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 7);
    const after_week = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 7);
    const date_end = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    const timelineQuery = query(
      collection(user, 'timeline'),
      where('Start', '>=', before_week),
      where('Start', '<=', after_week),
    );
    this.timelineSub = onSnapshot(timelineQuery, (snapshot) => {
      let timeline: Happen[] = this.state.timeline;
      snapshot.docChanges().forEach((v) => {
        const d = v.doc.data();
        if (!d || d.Start.toDate() > date_end || (d.End !== '-' && d.End.toDate() < date)) {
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
          await addDoc(timeline, { Baby: baby, Label: button.Name, Memo: this.state.memo, Start: new Date(), End: '-' });
        } else {
          await Promise.all(exist.docs.map((v) => {
            return updateDoc(doc(db(), 'Users', this.props.user, 'timeline', v.id), { End: new Date() });
          }));
        }
      } else {
        await addDoc(timeline, { Baby: baby, Label: button.Name, Memo: this.state.memo, Start: new Date(), End: new Date() });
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

  openDatePicker() {
    this.setState({ datePickerOpen: true });
  }

  closeDatePicker() {
    this.setState({ datePickerOpen: false });
  }

  async removeHappen(id: string | undefined) {
    if (!id) {
      return;
    }
    if (window.confirm('本当に削除しますか?')) {
      try {
        await deleteDoc(doc(db(), 'Users', this.props.user, 'timeline', id));
      }
      catch (e) {
        this.showError(e);
      }
    }
  }

  async updateHappen(id: string | undefined, propName: 'Start' | 'End' | 'Memo', value: unknown) {
    if (!id) {
      return;
    }
    try {
      const obj = this.state.timeline.find(t => t.ID === id);
      if (!obj) return;
      if (value === null || value === undefined) {
        // 日付がクリアされた場合は更新しない
        return;
      }
      switch (propName) {
        case 'Start':
          obj.Start = value as Date;
          break;
        case 'End':
          obj.End = value as Date | '-';
          break;
        case 'Memo':
          obj.Memo = value as string;
          break;
      }
      await updateDoc(doc(db(), 'Users', this.props.user, 'timeline', id), {
        Baby: obj.Baby,
        Label: obj.Label,
        Memo: obj.Memo,
        Start: obj.Start,
        End: obj.End,
      });
    }
    catch (e) {
      this.showError(e);
    }
    finally {
      this.setState({ openUpdate: false });
    }
  }

  openUpdateMemo(id: string | undefined) {
    this.setState({ updateID: id!, openUpdate: true });
  }

  render() {
    const date = this.state.date;
    const tomorrow = new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1);
    return (
      <div>
        <div id="buttons">
          {
            this.state.babies.map((b: Baby) => {
              return (
                <div key={b.ID}>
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
        <div style={{ height: "3em" }}></div>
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
          <Chart
            chartType="Timeline"
            options={{ hAxis: { minValue: this.state.date, maxValue: tomorrow } }}
            data={[
              [{ type: 'string', id: 'Name' }, { type: 'string', id: 'Action' }, { type: 'string', role: 'tooltip' }, { type: 'date', id: 'Start' }, { type: 'date', id: 'End' }],
              ...this.state.timeline.map(happen => [happen.Baby, happen.Label, happen.Memo, happen.Start, happen.End === '-' ? new Date() : happen.End])
            ]}
          />
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>名前</TableCell>
                <TableCell>ラベル</TableCell>
                <TableCell>開始時間</TableCell>
                <TableCell>終了時間</TableCell>
                <TableCell>メモ</TableCell>
                <TableCell>削除</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {
                this.state.timeline.sort((i, j) => i.Start.getUTCDate() - j.Start.getUTCDate()).map(t => {
                  return (
                    <TableRow key={t.ID}>
                      <TableCell>{t.Baby}</TableCell>
                      <TableCell>{t.Label}</TableCell>
                      <TableCell><DateTimePicker format="hh:mm a" value={t.Start} onChange={(date: Date | null) => this.updateHappen(t.ID, 'Start', date)} /></TableCell>
                      <TableCell>{t.End === '-' ? '-' : <DateTimePicker format="hh:mm a" value={t.End} onChange={(date: Date | null) => this.updateHappen(t.ID, 'End', date)} />}</TableCell>
                      <TableCell>{t.Memo}<IconButton onClick={() => this.openUpdateMemo(t.ID)}><Edit /></IconButton></TableCell>
                      <TableCell><IconButton color="secondary" onClick={() => this.removeHappen(t.ID)}><Delete /></IconButton></TableCell>
                    </TableRow>
                  );
                })
              }
            </TableBody>
          </Table>
        </LocalizationProvider>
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
        <Dialog open={this.state.openUpdate} onClose={() => this.setState({ open: false })}>
          <DialogTitle>メモ</DialogTitle>
          <DialogContent>
            <TextField id="memo_update" onChange={(event) => this.updateMemo(event.target.value)} defaultValue={this.state.timeline.find(h => h.ID === this.state.updateID)?.Memo} label="追加メモ" />
          </DialogContent>
          <DialogActions>
            <Button onClick={() => this.updateHappen(this.state.updateID, 'Memo', (document.getElementById('memo_update') as HTMLInputElement).value)} variant="contained" color="primary">保存</Button>
            <Button onClick={() => this.setState({ openUpdate: false })} variant="contained">キャンセル</Button>
          </DialogActions>
        </Dialog>
      </div>
    );
  }
}

export default connect(mapStateToProps, mapDispatchToProps)(Timeline);
