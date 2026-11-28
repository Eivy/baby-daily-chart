declare interface Baby {
  ID: string;
  Name: string;
  /** バーに使う色(#rrggbb)。色を導入する前の赤ちゃんには無い */
  Color?: string;
}

declare interface ButtonSetting {
  ID: string;
  Name: string;
  IsDuration: boolean;
  UseMemo: boolean;
  For: string;
}

declare interface Happen {
  ID: string | undefined;
  Baby: string;
  Label: string;
  Memo: string;
  /** 記録を作った人の UID(共有機能導入前の記録には無い) */
  By?: string;
  Start: Date;
  End: Date | '-';
}
