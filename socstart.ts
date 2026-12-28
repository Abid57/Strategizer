import { uid } from './db';

const SAMPLE: Record<string, [string, string]> = {
  Instagram: ['yourbrand', 'Follow'],
  Facebook: ['Your Brand Page', '＋ Follow'],
  TikTok: ['yourbrand', 'Follow'],
  YouTube: ['YourBrand', 'Subscribe'],
  LinkedIn: ['Your Company', '＋ Follow'],
  X: ['yourbrand', 'Follow'],
  Threads: ['yourbrand', 'Follow'],
  Pinterest: ['Your Brand', 'Follow'],
  Snapchat: ['yourbrand', 'Subscribe'],
  Reddit: ['yourbrand', 'Follow'],
};
export const blankPost = () => ({ id: uid(), caption: '' });
/** starting data for a new social profile preview: a demo profile and three empty post slots */
export const socialStart = (platform: string) => {
  const [name, cta] = SAMPLE[platform] ?? SAMPLE.Instagram;
  return {
    platform,
    social: true,
    profile: {
      name,
      handle: name.toLowerCase().replace(/\s+/g, ''),
      bio: platform === 'Instagram' ? 'Your tagline here' : 'Write a short bio here',
      s1: '0',
      s2: '1.2K',
      s3: '120',
      cta,
    },
    posts: [blankPost(), blankPost(), blankPost()],
  };
};
