import { create } from 'zustand';

type T = {
  id: string;
  label: string;
  mode: 'light' | 'dark';
  bg: string;
  dot: string;
  panel: string;
  panel2: string;
  border: string;
  text: string;
  muted: string;
  input: string;
  soft: string;
  page: string;
};
export const THEMES: T[] = [
  {
    id: 'dark',
    label: 'Dark',
    mode: 'dark',
    bg: '#161618',
    dot: '#2f2f34',
    panel: '#262629',
    panel2: '#323236',
    border: '#ffffff1f',
    text: '#f5f5f7',
    muted: '#98989f',
    input: '#1c1c1e',
    soft: '#0a84ff33',
    page: '#0e0e10',
  },
  {
    id: 'midnight',
    label: 'Midnight',
    mode: 'dark',
    bg: '#0d1424',
    dot: '#222e47',
    panel: '#18223a',
    panel2: '#222e4a',
    border: '#ffffff1f',
    text: '#eef2fb',
    muted: '#8f9ebc',
    input: '#0f1729',
    soft: '#0a84ff33',
    page: '#080d19',
  },
  {
    id: 'forest',
    label: 'Forest',
    mode: 'dark',
    bg: '#0e1b15',
    dot: '#223a2f',
    panel: '#18281f',
    panel2: '#213429',
    border: '#ffffff1f',
    text: '#eef7f1',
    muted: '#92b3a1',
    input: '#0f1c15',
    soft: '#30d15833',
    page: '#09120d',
  },
  {
    id: 'plum',
    label: 'Plum',
    mode: 'dark',
    bg: '#18101f',
    dot: '#31223f',
    panel: '#241830',
    panel2: '#2f2140',
    border: '#ffffff1f',
    text: '#f6eefc',
    muted: '#aa98c2',
    input: '#1a1124',
    soft: '#bf5af233',
    page: '#110a17',
  },
  {
    id: 'light',
    label: 'Light',
    mode: 'light',
    bg: '#f2f2f7',
    dot: '#c9c9d1',
    panel: '#ffffff',
    panel2: '#f2f2f7',
    border: '#0000001a',
    text: '#1d1d1f',
    muted: '#6e6e73',
    input: '#ffffff',
    soft: '#007aff1a',
    page: '#e9e9ee',
  },
  {
    id: 'sand',
    label: 'Sand',
    mode: 'light',
    bg: '#f6f0e4',
    dot: '#d9ccb0',
    panel: '#fffdf8',
    panel2: '#f1e9d8',
    border: '#3b2f2018',
    text: '#2f261a',
    muted: '#7d6e56',
    input: '#fffdf8',
    soft: '#ff9f0a22',
    page: '#ece3d0',
  },
  {
    id: 'sky',
    label: 'Sky',
    mode: 'light',
    bg: '#e9f1fa',
    dot: '#b9cfe6',
    panel: '#ffffff',
    panel2: '#e4edf8',
    border: '#10304d1a',
    text: '#12283f',
    muted: '#587290',
    input: '#ffffff',
    soft: '#007aff1f',
    page: '#dce8f5',
  },
];

export const currentTheme = (id: string) => THEMES.find((t) => t.id === id) ?? THEMES[0];

/** paints every colour of the whole app from the chosen theme */
export function applyTheme(id: string) {
  const t = currentTheme(id);
  const r = document.documentElement;
  const v: Record<string, string> = {
    canvas: t.bg,
    dot: t.dot,
    panel: t.panel,
    panel2: t.panel2,
    border: t.border,
    text: t.text,
    muted: t.muted,
    input: t.input,
    soft: t.soft,
    page: t.page,
    label: t.text,
    accent: t.mode === 'dark' ? '#64a8ff' : '#007aff',
  };
  Object.entries(v).forEach(([k, val]) => r.style.setProperty('--' + k, val));
  r.style.colorScheme = t.mode;
  r.dataset.theme = t.mode;
}

const KEY = 'strategizer.theme';
const load = () => {
  try {
    return localStorage.getItem(KEY) || 'dark';
  } catch {
    return 'dark';
  }
};
export const useTheme = create<{ id: string; set: (id: string) => void }>((set) => ({
  id: load(),
  set: (id) => {
    try {
      localStorage.setItem(KEY, id);
    } catch {
      /* ignore */
    }
    applyTheme(id);
    set({ id });
  },
}));
applyTheme(load());
