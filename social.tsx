import { useRef, useState } from 'react';
import { NodeResizer } from '@xyflow/react';
import { PlatformBadge, Sides, InlineText, useMenu } from './nodes';
import { putAsset, useAsset, VIDEO_ACCEPT, isVideoFile } from './assets';
import { useStore } from './store';
import { blankPost, socialStart } from './socstart';
import { uid } from './db';

type Layout = 'grid' | 'feed' | 'video' | 'masonry';
type Cfg = {
  logo: string;
  layout: Layout;
  cols: number;
  ratio: string;
  bg: string;
  fg: string;
  mut: string;
  line: string;
  card: string;
  acc: string;
  banner?: string;
  stats: [string, string, string];
  actions: string[];
  tabs: string[];
  follow: string;
  prefix: string;
  sample: string;
};

const SOC: Record<string, Cfg> = {
  Instagram: {
    logo: 'Instagram',
    layout: 'grid',
    cols: 3,
    ratio: '3/4',
    bg: '#ffffff',
    fg: '#000',
    mut: '#737373',
    line: '#dbdbdb',
    card: '#fafafa',
    acc: '#e1306c',
    stats: ['posts', 'followers', 'following'],
    actions: [],
    tabs: ['▦ Posts', '🎞 Reels', '🏷 Tagged'],
    follow: 'Follow',
    prefix: '',
    sample: 'yourbrand',
  },
  Facebook: {
    logo: 'Facebook',
    layout: 'feed',
    cols: 1,
    ratio: '16/10',
    bg: '#f0f2f5',
    fg: '#050505',
    mut: '#65676b',
    line: '#dadde1',
    card: '#ffffff',
    acc: '#1877f2',
    banner: 'linear-gradient(135deg,#4aa8ff,#1877f2 55%,#5b3df5)',
    stats: ['posts', 'followers', 'following'],
    actions: ['👍 Like', '💬 Comment', '↗ Share'],
    tabs: ['Posts', 'About', 'Photos', 'Videos'],
    follow: '＋ Follow',
    prefix: '',
    sample: 'Your Brand Page',
  },
  TikTok: {
    logo: 'TikTok',
    layout: 'grid',
    cols: 3,
    ratio: '9/16',
    bg: '#000000',
    fg: '#ffffff',
    mut: '#a1a1a8',
    line: '#2a2a2e',
    card: '#161618',
    acc: '#fe2c55',
    stats: ['following', 'followers', 'likes'],
    actions: [],
    tabs: ['▦ Videos', '🔒 Private', '❤ Liked'],
    follow: 'Follow',
    prefix: '@',
    sample: 'yourbrand',
  },
  YouTube: {
    logo: 'YouTube',
    layout: 'video',
    cols: 2,
    ratio: '16/9',
    bg: '#0f0f0f',
    fg: '#ffffff',
    mut: '#aaaaaa',
    line: '#272727',
    card: '#1a1a1a',
    acc: '#ff0033',
    banner: 'linear-gradient(135deg,#ff4d4d,#7a0010 70%,#1a0005)',
    stats: ['subscribers', 'videos', 'views'],
    actions: [],
    tabs: ['Home', 'Videos', 'Shorts', 'Playlists'],
    follow: 'Subscribe',
    prefix: '@',
    sample: 'YourBrand',
  },
  LinkedIn: {
    logo: 'LinkedIn',
    layout: 'feed',
    cols: 1,
    ratio: '16/10',
    bg: '#f3f2ef',
    fg: '#191919',
    mut: '#666666',
    line: '#e0dfdc',
    card: '#ffffff',
    acc: '#0a66c2',
    banner: 'linear-gradient(135deg,#6db3f2,#0a66c2 60%,#084c91)',
    stats: ['posts', 'followers', 'connections'],
    actions: ['👍 Like', '💬 Comment', '🔁 Repost', '✈ Send'],
    tabs: ['Posts', 'About', 'Videos'],
    follow: '＋ Follow',
    prefix: '',
    sample: 'Your Company',
  },
  X: {
    logo: 'X',
    layout: 'feed',
    cols: 1,
    ratio: '16/9',
    bg: '#000000',
    fg: '#e7e9ea',
    mut: '#71767b',
    line: '#2f3336',
    card: '#000000',
    acc: '#1d9bf0',
    banner: 'linear-gradient(135deg,#333639,#0f1419)',
    stats: ['posts', 'followers', 'following'],
    actions: ['💬', '🔁', '♡', '📊', '↗'],
    tabs: ['Posts', 'Replies', 'Media'],
    follow: 'Follow',
    prefix: '@',
    sample: 'yourbrand',
  },
  Threads: {
    logo: 'Threads',
    layout: 'feed',
    cols: 1,
    ratio: '4/5',
    bg: '#101010',
    fg: '#f3f5f7',
    mut: '#777777',
    line: '#2a2a2a',
    card: '#101010',
    acc: '#ffffff',
    stats: ['threads', 'followers', 'following'],
    actions: ['♡', '💬', '🔁', '✈'],
    tabs: ['Threads', 'Replies', 'Media'],
    follow: 'Follow',
    prefix: '',
    sample: 'yourbrand',
  },
  Pinterest: {
    logo: 'Pinterest',
    layout: 'masonry',
    cols: 2,
    ratio: '3/4',
    bg: '#ffffff',
    fg: '#111111',
    mut: '#767676',
    line: '#e1e1e1',
    card: '#f5f5f5',
    acc: '#e60023',
    stats: ['pins', 'followers', 'following'],
    actions: [],
    tabs: ['Created', 'Saved'],
    follow: 'Follow',
    prefix: '',
    sample: 'Your Brand',
  },
  Snapchat: {
    logo: 'Snapchat',
    layout: 'grid',
    cols: 3,
    ratio: '9/16',
    bg: '#fffc00',
    fg: '#111111',
    mut: '#4a4a00',
    line: '#e6e300',
    card: '#fffde0',
    acc: '#111111',
    stats: ['spotlights', 'subscribers', 'stories'],
    actions: [],
    tabs: ['Spotlight', 'Stories', 'Lenses'],
    follow: 'Subscribe',
    prefix: '',
    sample: 'yourbrand',
  },
  Reddit: {
    logo: 'Reddit',
    layout: 'feed',
    cols: 1,
    ratio: '16/10',
    bg: '#dae0e6',
    fg: '#1c1c1c',
    mut: '#787c7e',
    line: '#ccc',
    card: '#ffffff',
    acc: '#ff4500',
    banner: 'linear-gradient(135deg,#ff8a50,#ff4500 60%,#a82d00)',
    stats: ['posts', 'karma', 'followers'],
    actions: ['▲ 0 ▼', '💬 Comment', '↗ Share'],
    tabs: ['Posts', 'Comments', 'About'],
    follow: 'Follow',
    prefix: 'u/',
    sample: 'yourbrand',
  },
};
export const SOCIAL_PLATFORMS = Object.keys(SOC);

export type Post = {
  id: string;
  assetId?: string;
  assetType?: 'image' | 'video';
  name?: string;
  caption: string;
  importing?: boolean;
};
const blank = blankPost;
const nodeData = (id: string) => useStore.getState().nodes.find((n) => n.id === id)?.data as any;
const setPosts = (id: string, f: (p: Post[]) => Post[]) =>
  useStore.getState().updateData(id, { posts: f(nodeData(id)?.posts ?? []) });
const patchPost = (id: string, pid: string, patch: Partial<Post>) =>
  setPosts(id, (ps) => ps.map((p) => (p.id === pid ? { ...p, ...patch } : p)));

let queue: Promise<unknown> = Promise.resolve();
function attach(id: string, pid: string, f: File) {
  patchPost(id, pid, { importing: true, name: f.name });
  queue = queue.then(() =>
    putAsset(f)
      .then((a) =>
        patchPost(id, pid, { assetId: a.assetId, assetType: a.assetType as any, name: a.assetName, importing: false }),
      )
      .catch(() => patchPost(id, pid, { importing: false })),
  );
}
/** several files at once: each becomes its own post */
function attachMany(id: string, files: File[]) {
  const posts = files.map(() => blank());
  setPosts(id, (ps) => {
    // reuse empty slots first, then append
    const out = [...ps];
    const ids: string[] = [];
    for (const f of files) {
      void f;
      const e = out.find((p) => !p.assetId && !p.importing && !ids.includes(p.id));
      if (e) ids.push(e.id);
      else {
        const n = posts.shift()!;
        out.push(n);
        ids.push(n.id);
      }
    }
    files.forEach((f, i) => setTimeout(() => attach(id, ids[i], f), 0));
    return out;
  });
}

function Avatar({ id, p, size }: { id: string; p: any; size: number }) {
  const a = useAsset(p.avatarId);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div
      className="savatar nodrag"
      style={{ width: size, height: size }}
      title="Click to set the profile picture"
      onClick={(e) => {
        e.stopPropagation();
        input.current?.click();
      }}
    >
      <input
        ref={input}
        type="file"
        hidden
        accept="image/*"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          const r = await putAsset(f);
          useStore.getState().updateData(id, { profile: { ...p, avatarId: r.assetId } });
        }}
      />
      {a ? <img src={a.thumb ?? a.url} alt="" draggable={false} /> : <span>＋</span>}
    </div>
  );
}

function Slot({
  id,
  post,
  cfg,
  ratio,
  compact,
}: {
  id: string;
  post: Post;
  cfg: Cfg;
  ratio: string;
  compact?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const a = useAsset(post.assetId, playing);
  const [bad, setBad] = useState(false);
  const img = useRef<HTMLInputElement>(null),
    vid = useRef<HTMLInputElement>(null);
  const has = !!post.assetId;
  const pick = (ref: React.RefObject<HTMLInputElement | null>) => (e: React.MouseEvent) => {
    e.stopPropagation();
    ref.current?.click();
  };
  const onFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (f) {
      setPlaying(false);
      setBad(false);
      attach(id, post.id, f);
    }
    e.target.value = '';
  };
  return (
    <div
      className="sslot"
      style={{ aspectRatio: ratio }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault();
          e.stopPropagation();
        }
      }}
      onDrop={(e) => {
        const f = e.dataTransfer.files?.[0];
        if (f) {
          e.preventDefault();
          e.stopPropagation();
          attach(id, post.id, f);
        }
      }}
    >
      <input ref={img} type="file" hidden accept="image/*" onChange={onFile} />
      <input ref={vid} type="file" hidden accept={VIDEO_ACCEPT} onChange={onFile} />
      {post.importing ? (
        <div className="sempty">
          Adding…<small>{post.name}</small>
        </div>
      ) : has ? (
        <>
          {post.assetType === 'video' && playing && !a?.url ? (
            <div className="sempty">Downloading…</div>
          ) : post.assetType === 'video' && playing ? (
            <video
              className="nodrag"
              src={a?.url}
              controls
              autoPlay
              onError={() => {
                setBad(true);
                setPlaying(false);
              }}
              onEnded={() => setPlaying(false)}
            />
          ) : (
            <img src={a?.thumb ?? a?.url} alt="" draggable={false} />
          )}
          {post.assetType === 'video' && cfg.layout === 'grid' && !playing && <span className="svb">▶</span>}
          {post.assetType === 'video' && cfg.layout !== 'grid' && !playing && (
            <button
              className="splay nodrag"
              aria-label="Play"
              onClick={(e) => {
                e.stopPropagation();
                setBad(false);
                setPlaying(true);
              }}
            >
              ▶
            </button>
          )}
          {bad && (
            <div className="sempty bad">
              Can't play this format here<small>Use MP4 (H.264)</small>
            </div>
          )}
          <div className="stools nodrag">
            <button title="Replace with an image" onClick={pick(img)}>
              🖼
            </button>
            <button title="Replace with a video" onClick={pick(vid)}>
              🎬
            </button>
            <button
              title="Remove the file"
              onClick={(e) => {
                e.stopPropagation();
                patchPost(id, post.id, { assetId: undefined, assetType: undefined, name: undefined });
                setPlaying(false);
              }}
            >
              ✕
            </button>
          </div>
        </>
      ) : (
        <div className="sempty nodrag">
          {!compact && <small>Choose what goes here</small>}
          <div className="schoose">
            <button onClick={pick(img)}>🖼 Image</button>
            <button onClick={pick(vid)}>🎬 Video</button>
          </div>
          {!compact && <small>or drop a file</small>}
        </div>
      )}
      <span className="sacc" style={{ background: cfg.acc }} />
    </div>
  );
}

function Caption({ id, post, placeholder, cls }: { id: string; post: Post; placeholder: string; cls?: string }) {
  return (
    <textarea
      className={`scap nodrag nowheel ${cls ?? ''}`}
      rows={1}
      value={post.caption}
      placeholder={placeholder}
      onChange={(e) => {
        e.target.style.height = 'auto';
        e.target.style.height = e.target.scrollHeight + 'px';
        patchPost(id, post.id, { caption: e.target.value });
      }}
      onKeyDown={(e) => e.stopPropagation()}
    />
  );
}

function PostCard({ id, post, cfg, d, i }: { id: string; post: Post; cfg: Cfg; d: any; i: number }) {
  const [editing, setEditing] = useState(false);
  const pr = d.profile;
  const rm = (
    <button
      className="srm nodrag"
      title="Delete this post"
      onClick={() => setPosts(id, (ps) => ps.filter((p) => p.id !== post.id))}
    >
      ✕
    </button>
  );
  if (cfg.layout === 'grid' || cfg.layout === 'masonry') {
    const ratio = cfg.layout === 'masonry' ? ['3/4', '1/1', '2/3', '4/5'][i % 4] : cfg.ratio;
    return (
      <div className={`scell c-${cfg.layout}`}>
        <Slot id={id} post={post} cfg={cfg} ratio={ratio} compact />
        <div className="stools top nodrag">
          <button title="Caption" onClick={() => setEditing(!editing)}>
            ✎
          </button>
          <button title="Delete post" onClick={() => setPosts(id, (ps) => ps.filter((p) => p.id !== post.id))}>
            🗑
          </button>
        </div>
        {(editing || (cfg.layout === 'masonry' && post.caption)) && (
          <Caption id={id} post={post} placeholder="Add a caption" cls="gridcap" />
        )}
        {!editing && cfg.layout !== 'masonry' && post.caption && <div className="scapline">{post.caption}</div>}
      </div>
    );
  }
  if (cfg.layout === 'video') {
    return (
      <div className="svid">
        <Slot id={id} post={post} cfg={cfg} ratio="16/9" />
        <div className="svrow">
          <span className="sava mini">
            <PlatformBadge p={cfg.logo} size={16} />
          </span>
          <div className="svmeta">
            <Caption id={id} post={post} placeholder="Video title" cls="title" />
            <small>{pr.name} · 0 views · just now</small>
          </div>
          {rm}
        </div>
      </div>
    );
  }
  return (
    <div className="sfeed">
      <div className="sfhead">
        <span className="sava mini">
          <PlatformBadge p={cfg.logo} size={22} />
        </span>
        <div className="sfname">
          <b>{pr.name}</b>
          <small>
            {cfg.prefix}
            {pr.handle} · Just now
          </small>
        </div>
        {rm}
      </div>
      <Caption id={id} post={post} placeholder="Write the caption or text for this post…" />
      <Slot id={id} post={post} cfg={cfg} ratio={cfg.ratio} />
      <div className="sacts">
        {cfg.actions.map((a) => (
          <span key={a}>{a}</span>
        ))}
      </div>
    </div>
  );
}

function GenericSocial({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const cfg = SOC[d.platform] ?? SOC.Instagram;
  const pr = d.profile ?? socialStart(d.platform).profile;
  const posts: Post[] = d.posts ?? [];
  const many = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState(0);
  const set = (patch: any) => useStore.getState().updateData(id, { profile: { ...pr, ...patch } });
  const filled = posts.filter((p) => p.assetId).length;
  const cols = cfg.layout === 'video' ? 2 : cfg.cols;
  return (
    <div
      className={`soc ${selected ? 'sel' : ''} l-${cfg.layout}`}
      style={{
        ['--sbg' as any]: cfg.bg,
        ['--sfg' as any]: cfg.fg,
        ['--smut' as any]: cfg.mut,
        ['--sline' as any]: cfg.line,
        ['--scard' as any]: cfg.card,
        ['--sacc' as any]: cfg.acc,
        width: '100%',
        height: '100%',
      }}
    >
      <NodeResizer isVisible={selected} minWidth={300} minHeight={380} color="#0a84ff" />
      <Sides />
      <div className="sbar">
        <PlatformBadge p={cfg.logo} size={20} />
        <b>{d.platform} preview</b>
        <span className="sbadge">
          {posts.length} slot{posts.length === 1 ? '' : 's'} · {filled} filled
        </span>
        <button
          className="nodrag skeb"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <div className="sscroll nowheel nodrag">
        {cfg.banner && <div className="sbanner" style={{ background: cfg.banner }} />}
        <div className={`sprof ${cfg.banner ? 'withban' : ''}`}>
          <Avatar id={id} p={pr} size={cfg.banner ? 72 : 64} />
          <div className="sinfo">
            <InlineText className="sname" value={pr.name} onSave={(v) => set({ name: v })} />
            <small className="shandle">
              {cfg.prefix}
              <InlineText value={pr.handle} onSave={(v) => set({ handle: v })} />
            </small>
          </div>
          <button className="scta nodrag">{pr.cta}</button>
        </div>
        <div className="sstats">
          <span>
            <b>
              <InlineText value={pr.s1} onSave={(v) => set({ s1: v })} />
            </b>
            {cfg.stats[0]}
          </span>
          <span>
            <b>
              <InlineText value={pr.s2} onSave={(v) => set({ s2: v })} />
            </b>
            {cfg.stats[1]}
          </span>
          <span>
            <b>
              <InlineText value={pr.s3} onSave={(v) => set({ s3: v })} />
            </b>
            {cfg.stats[2]}
          </span>
        </div>
        <div className="sbio">
          <InlineText value={pr.bio} placeholder="Add a bio" onSave={(v) => set({ bio: v })} />
        </div>
        <div className="stabs">
          {cfg.tabs.map((t, i) => (
            <button key={t} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>
              {t}
            </button>
          ))}
        </div>
        <div className={`sposts ${cfg.layout}`} style={{ ['--cols' as any]: cols }}>
          {posts.map((p, i) => (
            <PostCard key={p.id} id={id} post={p} cfg={cfg} d={{ ...d, profile: pr }} i={i} />
          ))}
        </div>
        <div className="sadd nodrag">
          <button onClick={() => setPosts(id, (ps) => [...ps, blank()])}>＋ Add post</button>
          <button onClick={() => setPosts(id, (ps) => [...ps, blank(), blank(), blank()])}>＋ Add 3</button>
          <button onClick={() => many.current?.click()}>⬆ Upload several</button>
          <input
            ref={many}
            type="file"
            multiple
            hidden
            accept={`image/*,${VIDEO_ACCEPT}`}
            onChange={(e) => {
              const fs = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image') || isVideoFile(f));
              if (fs.length) attachMany(id, fs);
              e.target.value = '';
            }}
          />
        </div>
      </div>
    </div>
  );
}

export function SocialNode(props: { id: string; d: any; selected: boolean }) {
  return props.d.platform === 'Instagram' ? <InstaNode {...props} /> : <GenericSocial {...props} />;
}

const I = (d: string, extra?: React.ReactNode) => (
  <svg
    viewBox="0 0 24 24"
    width="24"
    height="24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d={d} />
    {extra}
  </svg>
);
const IC = {
  plus: I('M12 5v14M5 12h14'),
  menu: I('M4 7h16M4 12h16M4 17h16'),
  home: I('M4 11l8-7 8 7v9h-5v-6H9v6H4z'),
  reels: I('M5 4h14a1 1 0 011 1v14a1 1 0 01-1 1H5a1 1 0 01-1-1V5a1 1 0 011-1zM4 9h16M10 12.5l4 2.5-4 2.5z'),
  send: I('M21 3L3 10.5l7 3 3 7z M10 13.5L21 3'),
  search: I('M10.5 4a6.5 6.5 0 100 13 6.5 6.5 0 000-13zM20 20l-4.8-4.8'),
  grid: (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
      <path d="M3 3h5v5H3zM9.5 3h5v5h-5zM16 3h5v5h-5zM3 9.5h5v5H3zM9.5 9.5h5v5h-5zM16 9.5h5v5h-5zM3 16h5v5H3zM9.5 16h5v5h-5zM16 16h5v5h-5z" />
    </svg>
  ),
  repost: I('M17 3l3 3-3 3M4 11V9a3 3 0 013-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 01-3 3H4'),
  tagged: I(
    'M5 3h14a2 2 0 012 2v14a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM12 11a3 3 0 100-6 3 3 0 000 6zM6.5 19a5.5 5.5 0 0111 0',
  ),
  chev: I('M6 9l6 6 6-6'),
  threads: I(
    'M16.5 8.5C15.8 6.5 14 5.5 12 5.5c-3 0-5 2.2-5 6.5s2 6.5 5 6.5c2.6 0 4.2-1.4 4.2-3.4 0-2.2-1.8-3-4.2-3-1.5 0-2.3.7-2.3 1.6 0 1 .8 1.6 2 1.6 2 0 3.2-1.5 3.2-4.3z',
  ),
};
type HL = { id: string; label: string; assetId?: string };

function Highlight({ h, onChange, onRemove }: { h: HL; onChange: (p: Partial<HL>) => void; onRemove: () => void }) {
  const a = useAsset(h.assetId);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div className="ighl nodrag">
      <div className="ighc" title="Click to set the highlight picture" onClick={() => ref.current?.click()}>
        <input
          ref={ref}
          type="file"
          hidden
          accept="image/*"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) onChange({ assetId: (await putAsset(f)).assetId });
          }}
        />
        {a ? <img src={a.thumb ?? a.url} alt="" draggable={false} /> : <span />}
        <button
          className="ighx"
          title="Remove"
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
        >
          ✕
        </button>
      </div>
      <InlineText value={h.label} onSave={(v) => onChange({ label: v })} />
    </div>
  );
}

/** instagram profile: top bar, stats, bio, action buttons, highlights, tab icons, 3-column grid and the floating tab bar */
function InstaNode({ id, d, selected }: { id: string; d: any; selected: boolean }) {
  const cfg = SOC.Instagram;
  const pr = d.profile ?? socialStart('Instagram').profile;
  const posts: Post[] = d.posts ?? [];
  const many = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState(0);
  const set = (patch: any) => useStore.getState().updateData(id, { profile: { ...pr, ...patch } });
  const hls: HL[] = pr.hl ?? [
    { id: 'h1', label: 'Highlight' },
    { id: 'h2', label: 'Highlight' },
    { id: 'h3', label: 'Highlight' },
  ];
  const setHl = (n: HL[]) => set({ hl: n });
  const filled = posts.filter((p) => p.assetId).length;
  const ava = useAsset(pr.avatarId);
  const avIn = useRef<HTMLInputElement>(null);
  return (
    <div
      className={`soc ig ${selected ? 'sel' : ''}`}
      style={{
        ['--sbg' as any]: cfg.bg,
        ['--sfg' as any]: cfg.fg,
        ['--smut' as any]: cfg.mut,
        ['--sline' as any]: cfg.line,
        ['--scard' as any]: cfg.card,
        ['--sacc' as any]: cfg.acc,
        width: '100%',
        height: '100%',
      }}
    >
      <NodeResizer isVisible={selected} minWidth={300} minHeight={420} color="#0a84ff" />
      <Sides />
      <div className="igtop">
        <span className="ib">{IC.plus}</span>
        <span className="igh">
          <InlineText value={pr.handle} onSave={(v) => set({ handle: v })} />
          {IC.chev}
          <i className="igdot" />
        </span>
        <span className="ib">{IC.threads}</span>
        <span className="ib">{IC.menu}</span>
        <button
          className="nodrag skeb"
          aria-label="Menu"
          onClick={(e) => {
            e.stopPropagation();
            useMenu.getState().open({ id, x: e.clientX, y: e.clientY });
          }}
        >
          ⋯
        </button>
      </div>
      <div className="sscroll nowheel nodrag igscroll">
        <div className="igprof">
          <div className="igava" onClick={() => avIn.current?.click()} title="Click to set the profile picture">
            <input
              ref={avIn}
              type="file"
              hidden
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) set({ avatarId: (await putAsset(f)).assetId });
              }}
            />
            {ava ? <img src={ava.thumb ?? ava.url} alt="" draggable={false} /> : <span>＋</span>}
            <b className="igplus">+</b>
          </div>
          <div className="igright">
            <div className="igname">
              <InlineText value={pr.name} onSave={(v) => set({ name: v })} />
              <button
                className={`igver ${pr.ver === false ? 'off' : ''}`}
                title="Verified badge"
                onClick={() => set({ ver: pr.ver === false })}
              >
                ✔
              </button>
            </div>
            <div className="igstats">
              <span>
                <b>
                  <InlineText value={pr.s1} onSave={(v) => set({ s1: v })} />
                </b>
                posts
              </span>
              <span>
                <b>
                  <InlineText value={pr.s2} onSave={(v) => set({ s2: v })} />
                </b>
                followers
              </span>
              <span>
                <b>
                  <InlineText value={pr.s3} onSave={(v) => set({ s3: v })} />
                </b>
                following
              </span>
            </div>
          </div>
        </div>
        <div className="igbio">
          <div className="igcat">
            <InlineText value={pr.cat ?? 'Business category'} onSave={(v) => set({ cat: v })} />
          </div>
          <div className="igtext">
            <InlineText value={pr.bio} placeholder="Add a bio" onSave={(v) => set({ bio: v })} />
          </div>
        </div>
        <div className="igdash">
          <b>
            <InlineText value={pr.dashT ?? 'Your dashboard'} onSave={(v) => set({ dashT: v })} />
          </b>
          <small>
            <InlineText
              value={pr.dashS ?? 'Tools and resources just for businesses.'}
              onSave={(v) => set({ dashS: v })}
            />
          </small>
        </div>
        <div className="igbtns nodrag">
          <button>Edit profile</button>
          <button>Share profile</button>
          <button>Email</button>
        </div>
        <div className="ighls nodrag nowheel">
          <div className="ighl">
            <div
              className="ighc new"
              title="Add a highlight"
              onClick={() => setHl([...hls, { id: uid(), label: 'Highlight' }])}
            >
              {IC.plus}
            </div>
            <span>New</span>
          </div>
          {hls.map((h) => (
            <Highlight
              key={h.id}
              h={h}
              onChange={(pt) => setHl(hls.map((x) => (x.id === h.id ? { ...x, ...pt } : x)))}
              onRemove={() => setHl(hls.filter((x) => x.id !== h.id))}
            />
          ))}
        </div>
        <div className="igtabs">
          {[IC.grid, IC.reels, IC.repost, IC.tagged].map((ic, i) => (
            <button key={i} className={i === tab ? 'on' : ''} onClick={() => setTab(i)}>
              {ic}
            </button>
          ))}
        </div>
        <div className="sposts grid igposts" style={{ ['--cols' as any]: 3 }}>
          {posts.map((p, i) => (
            <PostCard key={p.id} id={id} post={p} cfg={cfg} d={{ ...d, profile: pr }} i={i} />
          ))}
        </div>
        <div className="sadd nodrag">
          <button onClick={() => setPosts(id, (ps) => [...ps, blank()])}>＋ Add post</button>
          <button onClick={() => setPosts(id, (ps) => [...ps, blank(), blank(), blank()])}>＋ Add 3</button>
          <button onClick={() => many.current?.click()}>⬆ Upload several</button>
          <span className="sbadge">
            {posts.length} slots · {filled} filled
          </span>
          <input
            ref={many}
            type="file"
            multiple
            hidden
            accept={`image/*,${VIDEO_ACCEPT}`}
            onChange={(e) => {
              const fs = Array.from(e.target.files ?? []).filter((f) => f.type.startsWith('image') || isVideoFile(f));
              if (fs.length) attachMany(id, fs);
              e.target.value = '';
            }}
          />
        </div>
        <div style={{ height: 64 }} />
      </div>
      <div className="ignav">
        <span>{IC.home}</span>
        <span>{IC.reels}</span>
        <span>{IC.send}</span>
        <span>{IC.search}</span>
        <span className="igme">{ava ? <img src={ava.thumb ?? ava.url} alt="" /> : null}</span>
      </div>
    </div>
  );
}
