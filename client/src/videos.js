import { api } from './api.js';
import { el } from './drawer.js';
import { svgIcon } from './icons.js';
import { sound } from './sound.js';

const FALLBACK_VIDEOS = [
  {
    id: 'flame_test',
    title: 'Flame Test for Metal Ions',
    unit: 'Analytical & Metal Ions',
    equation: 'Na⁺ → Golden Yellow | K⁺ → Lilac | Ca²⁺ → Brick Red | Cu²⁺ → Bluish-Green',
    observation: 'Clean the nichrome wire with concentrated HCl(aq) before dipping into each sample to avoid Na⁺ yellow contamination.',
    url: '/assets/videos/flame_test.mp4'
  },
  {
    id: 'titration',
    title: 'Acid-Base Titration (Phenolphthalein)',
    unit: 'Acids & Bases',
    equation: 'HCl(aq) + NaOH(aq) → NaCl(aq) + H₂O(l)',
    observation: 'Adding acid/alkali near the end-point produces a sharp colour shift from colourless to persistent pale pink (pH 8.3–10.0).',
    url: '/assets/videos/titration.mp4'
  },
  {
    id: 'effervescence',
    title: 'Metal + Dilute Acid Gas Evolution',
    unit: 'Acids & Reactions of Metals',
    equation: 'Mg(s) + 2HCl(aq) → MgCl₂(aq) + H₂(g)',
    observation: 'Vigorous effervescence of colourless H₂(g) bubbles; test with a burning splint for a characteristic "pop" sound.',
    url: '/assets/videos/effervescence.mp4'
  },
  {
    id: 'precipitation',
    title: 'Halide Precipitation Reaction',
    unit: 'Analytical & Qualitative Tests',
    equation: 'Ag⁺(aq) + I⁻(aq) → AgI(s)↓  (or Br⁻ cream / Cl⁻ white)',
    observation: 'Adding acidified AgNO₃(aq) forms an insoluble precipitate cloud that swirls and settles at the bottom of the beaker.',
    url: '/assets/videos/precipitation.mp4'
  }
];

export function matchVideoForTopic(text = '') {
  const s = String(text).toLowerCase();
  if (/flame|na\+|k\+|ca2\+|cu2\+|lilac|golden|brick/.test(s)) return 'flame_test';
  if (/titrat|phenolphthalein|methyl orange|burette|endpoint|end-point|neutrali|ph|acid|alkali/.test(s)) return 'titration';
  if (/effervescence|bubble|hydrogen|magnesium|carbonate|gas|pop/.test(s)) return 'effervescence';
  if (/precipitat|silver|halide|chloride|iodide|bromide|insoluble/.test(s)) return 'precipitation';
  return 'flame_test';
}

export async function openVideoTheater({ drawer, initialId = 'flame_test', showToast } = {}) {
  let videos = [...FALLBACK_VIDEOS];
  let activeId = initialId || 'flame_test';
  let playbackRate = 1.0;

  drawer.open('videos', 'Experiment Video Theater', (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Loading lab experiment videos…' }));
  });

  try {
    const res = await api.getVideos();
    if (Array.isArray(res?.videos) && res.videos.length > 0) {
      videos = res.videos;
    }
  } catch {
    // Keep built-in video metadata fallback if offline
  }

  if (!videos.some((v) => v.id === activeId)) {
    activeId = videos[0]?.id || 'flame_test';
  }

  const render = () => {
    const current = videos.find((v) => v.id === activeId) || videos[0];
    drawer.open('videos', 'Experiment Video Theater', (body) => {
      body.appendChild(
        el('div', { class: 'tabs' }, videos.map((v) =>
          el('button', {
            class: `tab-btn ${v.id === activeId ? 'active' : ''}`,
            onClick: () => {
              sound.playClick();
              activeId = v.id;
              render();
            }
          }, v.custom ? [svgIcon('film', 14), ` ${v.title}`] : [v.title.split(' (')[0]])
        ))
      );

      const videoEl = el('video', {
        class: 'video-player',
        src: current.url,
        controls: true,
        playsinline: true,
        autoplay: true,
        loop: true,
        preload: 'auto'
      });
      videoEl.playbackRate = playbackRate;
      videoEl.addEventListener('error', () => {
        showToast?.(`Could not play ${current.title}`);
      });

      const speedBtns = [0.5, 1.0, 1.5].map((rate) =>
        el('button', {
          class: `tab-btn ${playbackRate === rate ? 'active' : ''}`,
          text: `${rate}×`,
          onClick: () => {
            sound.playClick();
            playbackRate = rate;
            videoEl.playbackRate = rate;
            render();
          }
        })
      );

      body.appendChild(
        el('div', { class: 'video-theater' }, [
          videoEl,
          el('div', { class: 'row', style: 'margin-top:8px;' }, [
            el('div', { class: 'row', style: 'gap:6px;' }, [
              el('button', {
                class: 'btn primary',
                style: 'min-height:36px;padding:4px 12px;',
                onClick: () => {
                  sound.playClick();
                  if (videoEl.paused) videoEl.play().catch(() => {});
                  else videoEl.pause();
                }
              }, [svgIcon('play', 14), ' Play / Pause']),
              el('button', {
                class: 'btn',
                style: 'min-height:36px;padding:4px 12px;',
                onClick: () => {
                  sound.playClick();
                  videoEl.currentTime = 0;
                  videoEl.play().catch(() => {});
                }
              }, [svgIcon('rotate', 14), ' Replay'])
            ]),
            el('div', { class: 'row', style: 'gap:6px;' }, [
              el('span', { class: 'muted', text: 'Speed:' }),
              ...speedBtns
            ])
          ])
        ])
      );

      body.appendChild(
        el('div', { class: 'card' }, [
          el('div', { class: 'row' }, [
            el('strong', { text: current.title }),
            el('span', { class: 'badge', text: current.unit || 'Lab Demo' })
          ]),
          current.equation
            ? el('div', { class: 'rubric-item hit', style: 'font-family:monospace;font-weight:700;' }, [
                el('span', { text: current.equation })
              ])
            : null,
          el('span', { class: 'muted', text: current.observation || 'Custom classroom experiment recording.' })
        ])
      );
    });
  };

  render();
}
