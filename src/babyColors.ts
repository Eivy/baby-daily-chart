/**
 * 赤ちゃんごとの色。
 * 設定画面(Config.tsx)で選び、タイムラインのバー(TimelineChart.tsx)で使う。
 * バーの明るさは index.css の CSS 変数が light / dark に合わせて決めるので、
 * ここで決めるのは色相と彩度だけ(保存するのは #rrggbb の色そのもの)。
 */

/** 設定画面で見せる色の名前と、Firestore に保存する色 */
export interface BabyColor {
  Name: string;
  /** #rrggbb */
  Color: string;
}

/** 赤ちゃんに指定できる色。上から順に使えば重複しない
    (light / dark どちらでもバーの地色・枠・文字が読みやすい彩度に揃えてある) */
export const BABY_COLORS: BabyColor[] = [
  { Name: 'あか', Color: '#d32f2f' },
  { Name: 'だいだい', Color: '#ef6c00' },
  { Name: 'きいろ', Color: '#fbc02d' },
  { Name: 'みどり', Color: '#2e7d32' },
  { Name: 'みずいろ', Color: '#0288d1' },
  { Name: 'こん', Color: '#303f9f' },
  { Name: 'むらさき', Color: '#7b1fa2' },
  { Name: 'ピンク', Color: '#c2185b' },
  { Name: 'ちゃ', Color: '#795548' },
  { Name: 'ねずみ', Color: '#616161' },
];

/** バーに渡す CSS 変数(明るさは index.css と TimelineChart.css が決める) */
export interface BarColorVars {
  '--bar-hue': number;
  /** 指定した色の彩度。色が無い赤ちゃんは CSS 側の彩度を使う */
  '--bar-saturation'?: string;
}

/** 色として使える 16 進の値を #rrggbb に揃える(#abc や大文字も受けつける)。読めなければ undefined */
export function parseColor(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const matched = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
  if (!matched) {
    return undefined;
  }
  const hex = matched[1];
  const expanded = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  return '#' + expanded.toLowerCase();
}

/** 色相(0〜359)と彩度(0〜100)。明るさは入れない(light / dark で変わるので) */
function hueAndSaturation(hex: string): { hue: number; saturation: number } {
  const at = (from: number) => parseInt(hex.slice(from, from + 2), 16) / 255;
  const r = at(1);
  const g = at(3);
  const b = at(5);
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;

  let hue = 0;
  if (delta !== 0) {
    if (max === r) {
      hue = ((g - b) / delta) % 6;
    } else if (max === g) {
      hue = (b - r) / delta + 2;
    } else {
      hue = (r - g) / delta + 4;
    }
    hue = (hue * 60 + 360) % 360;
  }
  // 明るさを含む HSL の彩度(真っ白・真っ黒は 0)
  const lightness = (max + min) / 2;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * lightness - 1));
  return { hue: Math.round(hue), saturation: Math.round(saturation * 100) };
}

/** 色が指定されていない赤ちゃんの色相(名前からだけ決めるので並び順や更新で変わらない)。
    色を導入する前の赤ちゃんを今のタイムラインでも色付きで見せるための代替 */
export function nameHue(name: string): number {
  let hash = 0;
  for (const c of name) {
    hash = (hash * 31 + c.codePointAt(0)!) | 0;
  }
  return Math.abs(hash) % 360;
}

/** 記録バーに渡す色。指定された色を使い、色が無い赤ちゃんは名前から決める色相で色を補う */
export function barColorVars(name: string, color?: string): BarColorVars {
  const hex = parseColor(color);
  if (!hex) {
    return { '--bar-hue': nameHue(name) };
  }
  const { hue, saturation } = hueAndSaturation(hex);
  return { '--bar-hue': hue, '--bar-saturation': `${saturation}%` };
}

/** 設定画面などの色見本。指定した色をそのまま出し、色が無い赤ちゃんは名前から決める色相を見せる */
export function swatchColor(name: string, color?: string): string {
  return parseColor(color) ?? `hsl(${nameHue(name)}, 45%, 55%)`;
}

/** 新しい赤ちゃんに渡す色。まだ誰も使っていない色を上から順に、
    全部揃ったあとはいちばん少ない人を増やす(指定なしの赤ちゃんは色を使っていない扱い) */
export function nextBabyColor(babies: Baby[]): BabyColor {
  const counts = new Map<string, number>();
  BABY_COLORS.forEach((color) => counts.set(color.Color, 0));
  babies.forEach((baby) => {
    const color = parseColor(baby.Color);
    if (color !== undefined && counts.has(color)) {
      counts.set(color, counts.get(color)! + 1);
    }
  });

  let chosen = BABY_COLORS[0];
  let fewest = Number.MAX_SAFE_INTEGER;
  BABY_COLORS.forEach((color) => {
    const count = counts.get(color.Color)!;
    if (count < fewest) {
      fewest = count;
      chosen = color;
    }
  });
  return chosen;
}
