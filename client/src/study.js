import { api } from './api.js';
import { el } from './drawer.js';
import { chemCoinIcon, svgIcon } from './icons.js';
import { sound } from './sound.js';

const MASCOT_CHEERS = [
  'Crisp reasoning! Keep that streak burning!',
  'Chem Lab Wizard! Watch the atoms click together!',
  'First-try accuracy unlocks bonus CHEM coins!'
];

function buildProgressBar(phase) {
  const step = phase === 'main' ? 1 : phase === 'concept' ? 2 : 3;
  return el('div', { class: 'progress-steps', title: 'Lesson Progress' }, [
    el('div', { class: `progress-seg ${step >= 1 ? 'done' : ''}` }),
    el('div', { class: `progress-seg ${step === 2 ? 'warn' : step >= 3 ? 'done' : ''}` }),
    el('div', { class: `progress-seg ${step >= 3 ? 'done' : ''}` })
  ]);
}

function buildMascotBanner(phase, combo, customMsg = null) {
  const msg =
    customMsg ||
    (phase === 'concept'
      ? 'No rush! Check the core concept first, then retry the main question.'
      : phase === 'extension'
        ? 'Bonus round! Include key DSE marking terms for +1 to +2 extra CHEM coins.'
        : combo >= 2
          ? `${combo}× Combo Streak! You’re on fire!`
          : MASCOT_CHEERS[combo % MASCOT_CHEERS.length]);
  return el('div', { class: 'mascot-banner' }, [
    el('span', { class: 'mascot-avatar' }, [svgIcon('flask', 18)]),
    el('span', { text: msg }),
    combo >= 2 ? el('span', { class: 'badge amber' }, [svgIcon('flame', 13), ` ${combo}×`]) : null
  ]);
}

export async function openStudyDrawer({ drawer, state, refreshUser, showToast, onCelebration, makeSkipBtn }) {
  const cinematic = state.room?.cinematic;
  const benchEntry =
    state.room?.placedEntries.find((e) => e.item.item_id === 'bench' || e.item.item_id === 'titrate') ||
    state.room?.placedEntries[0] ||
    null;

  const opts = () => ({
    fullscreen: true,
    headerExtra: makeSkipBtn ? makeSkipBtn() : null,
    onExit: () => {
      cinematic?.reset();
      cinematic?.dollyBack();
    }
  });

  if (benchEntry) {
    cinematic?.dollyToBench(benchEntry);
  }

  drawer.open(
    'study',
    'Chemistry Practice',
    (body) => {
      body.appendChild(el('p', { class: 'muted', text: 'Loading question…' }));
    },
    null,
    opts()
  );

  try {
    const run = await api.startRun();
    renderRunInDrawer({ drawer, state, run, refreshUser, showToast, onCelebration, makeSkipBtn, opts });
  } catch (err) {
    drawer.open(
      'study',
      'Chemistry Practice',
      (body) => {
        body.appendChild(el('p', { text: err.message }));
      },
      null,
      opts()
    );
  }
}

function renderRunInDrawer({ drawer, state, run, refreshUser, showToast, onCelebration, makeSkipBtn, opts }) {
  const skillTipBox = el('div', { class: 'card', hidden: true });
  const cinematic = state.room?.cinematic;

  const triggerNextQuestion = () =>
    openStudyDrawer({ drawer, state, refreshUser, showToast, onCelebration, makeSkipBtn });

  const render = (cur) => {
    if (cur.phase === 'main' || cur.phase === 'concept') {
      cinematic?.playForTopic(`${cur.unit || ''} ${cur.stem || ''}`);
    }

    drawer.open(
      'study',
      'Chemistry Practice',
      (body) => {
        const bodyWrap = el('div', { class: 'study-fullscreen-wrap' });
        body.appendChild(bodyWrap);
        if (cur.phase === 'empty') {
          bodyWrap.appendChild(buildMascotBanner('main', 0, 'Great job finishing every available main question!'));
          bodyWrap.appendChild(
            el('div', { class: 'card' }, [
              el('strong', { text: 'All available main questions completed!' }),
              el('p', {
                class: 'muted',
                text: 'Check back when your teacher adds more questions, or visit classmates to greet & trade challenges!'
              })
            ])
          );
          return;
        }

        const prevLevel = state.boot?.me?.level || 1;
        const combo = state.combo || 0;
        const phaseLabel =
          cur.phase === 'main'
            ? `Main · Attempt #${cur.trial || 1}`
            : cur.phase === 'concept'
              ? 'Concept Check (solve to retry main)'
              : 'Extension Thinking (bonus CHEM coins)';

        bodyWrap.appendChild(buildProgressBar(cur.phase));
        bodyWrap.appendChild(
          el('div', { class: 'row' }, [
            el('div', { class: 'row', style: 'gap:6px;' }, [
              el('span', { class: 'badge', text: cur.unit || 'DSE Chemistry' }),
              el('span', { class: 'badge amber', text: phaseLabel })
            ])
          ])
        );

        bodyWrap.appendChild(buildMascotBanner(cur.phase, combo));
        bodyWrap.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));

        if (cur.hint) {
          bodyWrap.appendChild(
            el('div', { class: 'card', style: 'background:#fdecd8;' }, [
              el('strong', { text: 'Hint: ' }),
              el('span', { text: cur.hint })
            ])
          );
        }

        if (cur.phase === 'main' || cur.phase === 'concept') {
          if (cur.phase === 'main') {
            const skills = (state.inventory || []).filter((i) =>
              ['hint', 'formula', 'unit'].includes(i.item_id)
            );
            if (skills.length > 0) {
              const grouped = new Map();
              for (const s of skills) {
                if (!grouped.has(s.item_id)) grouped.set(s.item_id, s);
              }
              const labelMap = {
                hint: 'Concept Hint',
                formula: 'Formula Card',
                unit: 'Unit Card'
              };
              const bar = el('div', { class: 'row' }, [
                el('span', { class: 'muted', text: 'Skill Cards:' }),
                ...[...grouped.values()].map((inv) =>
                  el('button', {
                    class: 'tab-btn',
                    text: labelMap[inv.item_id],
                    onClick: async () => {
                      try {
                        const res = await api.useSkill(cur.id, inv.id, cur.rev);
                        const msg = res.hint || res.formula || res.unitNote;
                        skillTipBox.innerHTML = '';
                        skillTipBox.appendChild(el('strong', { text: `${labelMap[inv.item_id]}: ` }));
                        skillTipBox.appendChild(el('span', { text: msg }));
                        skillTipBox.hidden = false;
                        await refreshUser();
                      } catch (err) {
                        showToast(err.message);
                      }
                    }
                  })
                )
              ]);
              bodyWrap.appendChild(bar);
            }
            bodyWrap.appendChild(skillTipBox);
          }

          const choicesWrap = el('div', { style: 'display:flex;flex-direction:column;gap:10px;' });
          let studyLocked = false;
          for (const [key, text] of Object.entries(cur.choices || {})) {
            const cBtn = el('button', {
              class: 'btn choice-btn',
              text: `${key}. ${text}`,
              onClick: async () => {
                if (studyLocked) return;
                studyLocked = true;
                cBtn.blur?.();
                for (const b of choicesWrap.children) b.disabled = true;
                try {
                  const res = await api.submitAnswer(cur.id, cur.rev, cur.phase, key);
                  cBtn.classList.add(res.correct ? 'mcq-opt-correct' : 'mcq-opt-wrong');
                  if (res.correct) {
                    state.combo = (state.combo || 0) + 1;
                    sound.playCorrect(state.combo);
                    cinematic?.playSuccess({ colorHex: '#41EECE', avatar: state.playerAvatar });
                    state.playerAvatar?.say(`+${res.exp || 0} EXP!`);
                  } else {
                    state.combo = 0;
                    sound.playWrong();
                    cinematic?.playCurious({ avatar: state.playerAvatar });
                  }
                  if (res.balance) {
                    await refreshUser();
                    const newLevel = state.boot?.me?.level || 1;
                    if (newLevel > prevLevel) {
                      sound.playLevelUp();
                      showToast(`Level Up! Welcome to Lv.${newLevel}!`, 3800);
                      onCelebration?.('#FFD166');
                    }
                  }
                  setTimeout(() => {
                    if (res.phase === 'done') {
                      if (res.correct) onCelebration?.('#41EECE');
                      showDone(body, res);
                    } else if (res.phase === 'extension') {
                      onCelebration?.('#41EECE');
                      showToast(`First-try correct! +${res.token} CHEM coins · +${res.exp} EXP`);
                      render({ ...cur, ...res });
                    } else if (cur.phase === 'main' && !res.correct) {
                      showToast('Let’s check the underlying concept first!');
                      render({ ...cur, ...res, hint: null });
                    } else if (cur.phase === 'concept' && res.correct) {
                      showToast('Concept mastered! Now retry the main question.');
                      render({ ...cur, ...res, hint: null });
                    } else {
                      render({ ...cur, ...res });
                    }
                  }, 420);
                } catch (err) {
                  studyLocked = false;
                  for (const b of choicesWrap.children) b.disabled = false;
                  showToast(err.message);
                }
              }
            });
            choicesWrap.appendChild(cBtn);
          }
          bodyWrap.appendChild(choicesWrap);
        } else if (cur.phase === 'extension') {
          const ta = el('textarea', {
            class: 'textarea',
            maxlength: '600',
            placeholder: 'Write your chemistry explanation (max 600 chars, or submit blank to view the model answer)'
          });
          bodyWrap.appendChild(ta);
          bodyWrap.appendChild(
            el('div', { class: 'row' }, [
              el('span', { class: 'muted', text: '≥80% = +2 CHEM coins · ≥50% = +1 CHEM coin' }),
              el('button', {
                class: 'btn primary',
                text: 'Submit Explanation',
                onClick: async () => {
                  try {
                    const res = await api.submitExtension(cur.id, cur.rev, ta.value);
                    if (res.balance) await refreshUser();
                    if (res.token > 0) {
                      sound.playCorrect((state.combo || 0) + 1);
                      cinematic?.playSuccess({ colorHex: '#FFD464', avatar: state.playerAvatar });
                      onCelebration?.('#FFD464');
                    } else {
                      sound.playWrong();
                      cinematic?.playCurious({ avatar: state.playerAvatar });
                    }
                    showExtensionResult(body, res);
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            ])
          );
        }
      },
      null,
      opts()
    );
  };

  const showDone = (body, res) => {
    body.innerHTML = '';
    const wrap = el('div', { class: 'study-fullscreen-wrap' });
    body.appendChild(wrap);
    wrap.appendChild(buildProgressBar('extension'));
    wrap.appendChild(buildMascotBanner('main', state.combo || 1, 'Question Complete! Ready for the next challenge?'));
    wrap.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: 'Question Complete!' }),
        el('p', { text: `Rewards earned: +${res.token || 0} CHEM coins, +${res.exp || 0} EXP` })
      ])
    );
    wrap.appendChild(
      el('div', { class: 'row' }, [
        el('button', {
          class: 'btn primary',
          text: 'Next Question',
          onClick: triggerNextQuestion
        })
      ])
    );
  };

  const showExtensionResult = (body, res) => {
    body.innerHTML = '';
    const wrap = el('div', { class: 'study-fullscreen-wrap' });
    body.appendChild(wrap);
    wrap.appendChild(
      el('div', { class: 'row' }, [
        el('span', { class: 'badge', text: `Key Points Hit: ${res.percent}%` }),
        el('span', { class: 'badge amber', text: `Extension Bonus +${res.token} CHEM coins` })
      ])
    );
    wrap.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: 'Model Answer' }),
        el('p', { text: res.reference })
      ])
    );
    const list = el('div', { style: 'display:flex;flex-direction:column;gap:6px;' });
    for (const [label, hit] of res.points || []) {
      list.appendChild(
        el('div', { class: `rubric-item ${hit ? 'hit' : ''}` }, [
          el('span', { text: label }),
          hit
            ? el('span', { class: 'icon-label' }, [svgIcon('check', 14), ' Matched'])
            : el('span', { text: 'Missed' })
        ])
      );
    }
    wrap.appendChild(list);
    wrap.appendChild(
      el('button', {
        class: 'btn primary',
        text: 'Continue to Next Question',
        onClick: triggerNextQuestion
      })
    );
  };

  render(run);
}

export function openLimitNoticeModal({
  drawer,
  drawerName = 'limit_notice',
  title = 'Limit Reached',
  subtitle = '',
  badgeText = 'Limit Reached',
  iconName = 'clock',
  accent = 'amber', // 'amber' | 'teal' | 'sky'
  actions = []
}) {
  const palettes = {
    amber: { grad: 'linear-gradient(135deg,#F59E0B,#D97706)', bg: '#FFFBEB', border: '#F59E0B', text: '#92400E', pillBg: '#FEF3C7' },
    teal: { grad: 'linear-gradient(135deg,#0D9488,#0F766E)', bg: '#F0FDFA', border: '#14B8A6', text: '#115E59', pillBg: '#CCFBF1' },
    sky: { grad: 'linear-gradient(135deg,#0EA5E9,#0369A1)', bg: '#F0F9FF', border: '#38BDF8', text: '#075985', pillBg: '#E0F2FE' }
  };
  const pal = palettes[accent] || palettes.amber;
  drawer.open(drawerName, title, (body) => {
    const wrap = el('div', { class: 'study-fullscreen-wrap', style: 'justify-content:center;align-items:center;padding:12px;' });
    const card = el('div', {
      class: 'card',
      style: `width:min(440px,100%);padding:0;overflow:hidden;border:2px solid ${pal.border};background:${pal.bg};box-shadow:0 18px 40px rgba(15,23,42,0.14);`
    }, [
      el('div', {
        style: `background:${pal.grad};color:#fff;padding:22px 20px;display:flex;flex-direction:column;align-items:center;text-align:center;gap:10px;`
      }, [
        el('div', {
          style: 'width:56px;height:56px;border-radius:999px;background:rgba(255,255,255,0.22);display:flex;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,0.45);'
        }, [svgIcon(iconName, 28)]),
        el('strong', { style: 'font-size:19px;line-height:1.2;', text: title }),
        badgeText
          ? el('span', {
              style: 'background:rgba(255,255,255,0.22);color:#fff;padding:4px 12px;border-radius:999px;font-size:12px;font-weight:800;',
              text: badgeText
            })
          : null
      ]),
      el('div', { style: 'padding:18px 20px;display:flex;flex-direction:column;gap:14px;text-align:center;' }, [
        subtitle ? el('p', { style: `margin:0;font-size:13.5px;line-height:1.5;color:${pal.text};font-weight:600;`, text: subtitle }) : null,
        el('div', { style: 'display:flex;flex-direction:column;gap:8px;' }, [
          ...actions,
          el('button', {
            class: 'btn',
            style: 'min-height:42px;',
            text: 'Got It',
            onClick: () => drawer.close()
          })
        ])
      ])
    ]);
    wrap.appendChild(card);
    body.appendChild(wrap);
  }, null, { fullscreen: true });
}

export async function openVisitChallengeDrawer({
  drawer,
  visitId,
  hostName,
  refreshUser,
  showToast,
  onCelebration,
  state
}) {
  const fsOpts = { fullscreen: true };
  drawer.open('visit_challenge', `${hostName}'s Challenge`, (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Loading challenge…' }));
  }, null, fsOpts);
  try {
    const ch = await api.startVisitChallenge(visitId);
    drawer.open('visit_challenge', `${hostName}'s Challenge`, (body) => {
      const wrap = el('div', { class: 'study-fullscreen-wrap' });
      wrap.appendChild(
        el('div', { class: 'row' }, [
          el('span', { class: 'badge', text: ch.unit || 'Visit Challenge' }),
          el('span', { class: 'badge amber', text: '1 attempt per visit · +3 EXP (up to 3 hosts/day)' })
        ])
      );
      wrap.appendChild(el('div', { class: 'card' }, [el('strong', { text: ch.stem })]));
      const choicesWrap = el('div', { class: 'mcq-choice-list' });
      const btnByKey = new Map();
      let locked = false;
      for (const [key, text] of Object.entries(ch.choices || {})) {
        const btn = el('button', {
          class: 'btn choice-btn mcq-native-choice',
          onClick: async () => {
            if (locked) return;
            locked = true;
            btn.blur?.();
            for (const b of choicesWrap.children) b.disabled = true;
            try {
              const res = await api.submitAnswer(ch.id, ch.rev, 'visit', key);
              if (res.balance) await refreshUser();
              if (res.correct) {
                btn.classList.add('mcq-opt-correct');
                state?.room?.cinematic?.playSuccess({ colorHex: '#FFAE54', avatar: state?.playerAvatar });
                onCelebration?.('#FFAE54');
              } else {
                btn.classList.add('mcq-opt-wrong');
                if (res.answer) btnByKey.get(res.answer)?.classList.add('mcq-opt-correct');
                state?.room?.cinematic?.playCurious({ avatar: state?.playerAvatar });
              }
              const ansKey = res.answer || (res.correct ? key : '');
              const ansText = ansKey && ch.choices?.[ansKey] ? `${ansKey}. ${ch.choices[ansKey]}` : ansKey;
              wrap.appendChild(
                el('div', { class: `card mcq-result-card ${res.correct ? 'is-correct' : 'is-wrong'}`, role: 'status' }, [
                  el('div', { class: 'mcq-result-banner' }, [
                    svgIcon(res.correct ? 'check' : 'x', 16),
                    el('strong', { text: res.correct ? (res.exp > 0 ? `Correct! +${res.exp} EXP` : 'Correct!') : `Wrong (${key})` })
                  ]),
                  ansText ? el('p', { style: 'margin:0;font-weight:700;', text: `Correct Answer: ${ansText}` }) : null
                ])
              );
            } catch (err) {
              locked = false;
              for (const b of choicesWrap.children) b.disabled = false;
              showToast(err.message);
            }
          }
        }, [el('span', { class: 'mcq-choice-pill', text: key }), el('span', { class: 'mcq-choice-text', text: String(text) })]);
        btnByKey.set(key, btn);
        choicesWrap.appendChild(btn);
      }
      wrap.appendChild(choicesWrap);
      body.appendChild(wrap);
    }, null, fsOpts);
  } catch (err) {
    const msg = String(err.message || '');
    const isCooldown = msg.includes('COOLDOWN') || msg.toLowerCase().includes('cooldown');
    const waitSec = Math.max(0, Number(err?.extra?.nextSec || state?.boot?.me?.teacherChallengeNextSec || 0));
    const fmtWait = (sec) => {
      const s = Math.max(0, Math.round(sec));
      if (s < 60) return `${s}s`;
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      return h > 0 ? `${h}h ${m}m` : `${m}m`;
    };
    const waitText = waitSec > 0 ? fmtWait(waitSec) : '';
    openLimitNoticeModal({
      drawer,
      drawerName: 'visit_challenge',
      title: isCooldown ? 'Challenge Cooling Down' : 'Challenge Limit Reached',
      subtitle: isCooldown
        ? waitText
          ? `You can challenge the Teacher again in ${waitText} (2h cooldown).`
          : 'You can challenge the Teacher once every 2 hours. Come back soon!'
        : (msg || 'You have already completed this challenge.'),
      badgeText: isCooldown && waitText ? `Next in ${waitText}` : 'Teacher Challenge · 2h Cooldown',
      iconName: 'clock',
      accent: 'amber'
    });
  }
}

/**
 * Daily Solo Basic Practice (strictly 5 very basic questions/day, extra EXP only).
 */
export async function openIncomingChallengeDrawer({
  drawer,
  challenge,
  refreshUser,
  showToast,
  onCelebration,
  state,
  onDone = null
}) {
  const title = el('span', { class: 'icon-label' }, [
    chemCoinIcon(18),
    `Challenge from ${challenge.sender_name}`
  ]);
  const opts = { fullscreen: true };
  drawer.open('incoming_challenge', title, (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Loading challenge question…' }));
  }, null, opts);

  const renderChal = (cur) => {
    drawer.open('incoming_challenge', title, (body) => {
      const wrap = el('div', { class: 'study-fullscreen-wrap' });
      body.appendChild(wrap);
      wrap.appendChild(
        el('div', { class: 'row' }, [
          el('span', { class: 'badge', text: cur.unit || 'Lab Challenge' }),
          el('span', { class: 'badge amber', text: `From: ${cur.senderName || challenge.sender_name}` })
        ])
      );
      wrap.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));
      const list = el('div', { class: 'mcq-choice-list' });
      const btnByKey = new Map();
      let locked = false;
      for (const [k, t] of Object.entries(cur.choices || {})) {
        const btn = el('button', {
          class: 'btn choice-btn mcq-native-choice',
          onClick: async () => {
            if (locked) return;
            locked = true;
            btn.blur?.();
            for (const b of list.children) b.disabled = true;
            try {
              const res = await api.answerChallenge(cur.id, cur.rev, k);
              if (res.correct) {
                btn.classList.add('mcq-opt-correct');
                sound.playCorrect(2);
                onCelebration?.('#41EECE');
              } else {
                btn.classList.add('mcq-opt-wrong');
                if (res.answer) btnByKey.get(res.answer)?.classList.add('mcq-opt-correct');
                sound.playWrong();
              }
              const ansKey = res.answer || (res.correct ? k : '');
              const ansText = ansKey && cur.choices?.[ansKey] ? `${ansKey}. ${cur.choices[ansKey]}` : ansKey;
              wrap.appendChild(
                el('div', { class: `card mcq-result-card ${res.correct ? 'is-correct' : 'is-wrong'}`, role: 'status' }, [
                  el('div', { class: 'mcq-result-banner' }, [
                    svgIcon(res.correct ? 'check' : 'x', 16),
                    el('strong', { text: res.correct ? `Correct! +${res.token} · +${res.exp} EXP` : `Wrong (${k})` })
                  ]),
                  ansText ? el('p', { style: 'margin:0;font-weight:700;', text: `Correct Answer: ${ansText}` }) : null
                ])
              );
              await onDone?.();
              if (res.balance) await refreshUser();
            } catch (err) {
              locked = false;
              for (const b of list.children) b.disabled = false;
              showToast(err.message);
            }
          }
        }, [el('span', { class: 'mcq-choice-pill', text: k }), el('span', { class: 'mcq-choice-text', text: String(t) })]);
        btnByKey.set(k, btn);
        list.appendChild(btn);
      }
      wrap.appendChild(list);
    }, null, opts);
  };

  try {
    const data = await api.acceptChallenge(challenge.id);
    renderChal(data);
  } catch (err) {
    drawer.open('incoming_challenge', title, (body) => {
      body.appendChild(el('p', { text: err.message }));
    }, null, opts);
  }
}

export async function openBasicPracticeDrawer({ drawer, state, refreshUser, showToast, onCelebration }) {
  const fsOpts = { fullscreen: true, questionMode: true, wide: true };
  const renderLoad = () => {
    drawer.open('basic_practice', 'Daily Practice (1/day)', (body) => {
      body.appendChild(el('div', { class: 'study-fullscreen-wrap' }, [el('p', { class: 'muted', text: 'Loading basic chemistry question…' })]));
    }, null, fsOpts);
  };
  renderLoad();

  try {
    const [qRes, chalData] = await Promise.all([
      api.startBasicPractice().catch((err) => ({ _err: err })),
      api.getMyChallenges().catch(() => ({ pending: [], todayCount: 0, dailyCap: 5 }))
    ]);
    const pendingChals = Array.isArray(chalData?.pending) ? chalData.pending : [];
    const q = qRes && !qRes._err ? qRes : null;
    if (!q && pendingChals.length === 0) {
      throw qRes?._err || new Error('Daily practice already completed today');
    }
    let hintText = null;
    const renderQ = (cur) => {
      drawer.open('basic_practice', 'Daily Practice & Challenges', (body) => {
        const fsWrap = el('div', { class: 'study-fullscreen-wrap' });
        if (pendingChals.length > 0) {
          const inboxCard = el('div', { class: 'card', style: 'background:rgba(254,243,199,0.45);border-color:#F59E0B;gap:8px;' }, [
            el('div', { class: 'row' }, [
              el('strong', { text: `Incoming Challenges (${pendingChals.length} waiting)` }),
              el('span', { class: 'badge amber', text: `${chalData.todayCount ?? pendingChals.length}/${chalData.dailyCap || 5} today` })
            ])
          ]);
          for (const ch of pendingChals) {
            inboxCard.appendChild(
              el('div', { class: 'row', style: 'padding:6px 8px;border-radius:10px;background:rgba(255,255,255,0.85);' }, [
                el('div', {}, [
                  el('strong', { text: `Sent by ${ch.sender_name}` }),
                  el('div', { class: 'muted', style: 'font-size:12px;', text: ch.unit || 'Lab Challenge' })
                ]),
                el('button', {
                  class: 'btn primary',
                  style: 'min-height:34px;padding:4px 12px;font-size:12.5px;',
                  text: 'Accept',
                  onClick: () =>
                    openIncomingChallengeDrawer({
                      drawer,
                      challenge: ch,
                      refreshUser,
                      showToast,
                      onCelebration,
                      state,
                      onDone: refreshUser
                    })
                })
              ])
            );
          }
          fsWrap.appendChild(inboxCard);
        }
        if (!cur) {
          fsWrap.appendChild(
            el('div', { class: 'card', style: 'background:rgba(236,253,245,0.8);border-color:#10B981;' }, [
              el('strong', { text: 'Daily Practice Complete (1/1)' }),
              el('p', { class: 'muted', style: 'margin:4px 0 0;', text: 'Tap Accept above to answer incoming challenges sent by your classmates!' })
            ])
          );
          body.appendChild(fsWrap);
          return;
        }
        fsWrap.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'badge', text: cur.unit || 'Fundamentals' }),
            el('span', { class: 'badge amber', text: `${cur.countToday || 0} / ${cur.dailyCap || 1} solved today · resets 06:00 HKT` })
          ])
        );
        fsWrap.appendChild(
          el('div', { class: 'mascot-banner' }, [
            el('span', { class: 'mascot-avatar' }, [svgIcon('flask', 18)]),
            el('span', { text: 'Master Periodic Table, units, and lab basics to earn extra EXP for leveling up!' })
          ])
        );
        fsWrap.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));
        if (hintText) {
          fsWrap.appendChild(
            el('div', { class: 'card', style: 'background:#fdecd8;' }, [
              el('strong', { text: 'Hint: ' }),
              el('span', { text: hintText })
            ])
          );
        }
        const wrap = el('div', { style: 'display:flex;flex-direction:column;gap:10px;' });
        let bpLocked = false;
        for (const [key, text] of Object.entries(cur.choices || {})) {
          const bpBtn = el('button', {
            class: 'btn choice-btn',
            text: `${key}. ${text}`,
            onClick: async () => {
              if (bpLocked) return;
              bpLocked = true;
              bpBtn.blur?.();
              for (const b of wrap.children) b.disabled = true;
              try {
                const res = await api.answerBasicPractice(cur.id, key);
                if (!res.correct) {
                  bpBtn.classList.add('mcq-opt-wrong');
                  sound.playWrong();
                  hintText = res.hint;
                  state?.room?.cinematic?.playCurious({ avatar: state?.playerAvatar });
                  setTimeout(() => renderQ({ ...cur, trials: res.trials }), 420);
                  return;
                }
                bpBtn.classList.add('mcq-opt-correct');
                sound.playCorrect(1);
                state?.room?.cinematic?.playSuccess({ colorHex: '#2DD4BF', avatar: state?.playerAvatar });
                onCelebration?.('#2DD4BF');
                state?.playerAvatar?.say(`+${res.exp} EXP!`);
                await refreshUser();
                setTimeout(() => {
                  drawer.open('basic_practice', 'Daily Basic Practice', (doneBody) => {
                    const dw = el('div', { class: 'study-fullscreen-wrap' });
                    dw.appendChild(
                      el('div', { class: 'card mcq-result-card is-correct' }, [
                        el('div', { class: 'mcq-result-banner' }, [svgIcon('check', 16), el('strong', { text: 'Correct!' })]),
                        el('p', {
                          text: `Earned +${res.exp} EXP on attempt #${res.trials}. Progress today: ${res.countToday}/${res.dailyCap}.`
                        }),
                        el('p', {
                          class: 'muted',
                          text: 'Tip: To earn CHEM coins, run 12h Bench Experiments, visit classmates to trade challenges, or greet them for EXP!'
                        })
                      ])
                    );
                    if (res.countToday < res.dailyCap) {
                      dw.appendChild(
                        el('button', {
                          class: 'btn primary',
                          style: 'align-self:flex-start;min-height:46px;padding:10px 24px;',
                          text: 'Next Basic Question',
                          onClick: () => openBasicPracticeDrawer({ drawer, state, refreshUser, showToast, onCelebration })
                        })
                      );
                    } else {
                      dw.appendChild(
                        el('div', { class: 'badge amber', text: 'Daily practice complete (1/1)! Resets at 06:00 HKT tomorrow.' })
                      );
                    }
                    doneBody.appendChild(dw);
                  }, null, fsOpts);
                }, 420);
              } catch (err) {
                bpLocked = false;
                for (const b of wrap.children) b.disabled = false;
                showToast(err.message);
              }
            }
          });
          wrap.appendChild(bpBtn);
        }
        fsWrap.appendChild(wrap);
        body.appendChild(fsWrap);
      }, null, fsOpts);
    };
    renderQ(q);
  } catch (err) {
    openLimitNoticeModal({
      drawer,
      drawerName: 'basic_practice',
      title: 'Daily Practice Complete!',
      subtitle: 'You have completed today’s 1/1 Daily Practice. Resets daily at 06:00 HKT!',
      badgeText: '1 / 1 Completed · Resets 06:00 HKT',
      iconName: 'check',
      accent: 'teal'
    });
  }
}

/**
 * Bench Assist Pedagogy Loop when visiting a Classmate's or Teacher's active experiment bench.
 * Powered by verified ASTRA 6.3 HKDSE Chemistry MCQ Bank (552 keyed questions, figures, source labels, progressive hints).
 */
function openMcqLightbox(imgUrl, sourceLabel) {
  const overlay = el('div', { class: 'mcq-lightbox' });
  const close = () => {
    window.removeEventListener('keydown', onKey);
    overlay.remove();
  };
  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });
  window.addEventListener('keydown', onKey);

  overlay.append(
    el('div', { class: 'mcq-lightbox-bar' }, [
      el('span', { text: sourceLabel || 'Exam Figure Zoom' }),
      el('button', {
        class: 'btn',
        style: 'min-height:36px;padding:4px 14px;font-size:13px;',
        text: 'Close',
        onClick: close
      })
    ]),
    el('div', { class: 'mcq-lightbox-scroll' }, [
      el('img', { src: imgUrl, alt: sourceLabel || 'Enlarged question figure' })
    ])
  );
  document.body.appendChild(overlay);
}

export async function openBenchAssistDrawer({
  drawer,
  visitId,
  benchExp,
  hostName,
  isTeacherHost,
  refreshUser,
  onAssistDone,
  showToast,
  onCelebration,
  state,
  apparatus = null
}) {
  const cinematic = state?.room?.cinematic;
  const benchEntry = state?.room?.placedEntries?.find((e) => e.placement?.id === benchExp.bench_inv_id) || null;
  if (benchEntry) cinematic?.dollyToBench(benchEntry);

  const title = isTeacherHost ? `Teacher Lab Assist · ${benchExp.name}` : `Assist ${hostName} · ${benchExp.name}`;
  const drawerOpts = {
    fullscreen: true,
    questionMode: true,
    wide: true,
    onExit: () => {
      cinematic?.reset();
      cinematic?.dollyBack();
    }
  };

  let chosenApparatus = apparatus;
  if (!chosenApparatus && !benchExp.myAssistPhase) {
    await new Promise((resolve) => {
      let resolved = false;
      const done = (val) => {
        if (resolved) return;
        resolved = true;
        resolve(val);
      };
      const makeApparatusSvg = (kind) => {
        let svg = '';
        if (kind === 'beaker') {
          svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="liqB" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#7DD3FC"/><stop offset="100%" stop-color="#0284C7"/></linearGradient></defs><path d="M18 16 L16 20 L20 20 L20 64 Q20 70 26 70 L54 70 Q60 70 60 64 L60 16 Z" fill="#F0F9FF" stroke="#334155" stroke-width="2.6" stroke-linejoin="round"/><path d="M21 40 L59 40 L59 64 Q59 68 54 68 L26 68 Q21 68 21 64 Z" fill="url(#liqB)" opacity="0.88"/><ellipse cx="40" cy="40" rx="19" ry="3" fill="#BAE6FD"/><line x1="25" y1="30" x2="32" y2="30" stroke="#475569" stroke-width="1.8"/><line x1="25" y1="42" x2="34" y2="42" stroke="#475569" stroke-width="1.8"/><line x1="25" y1="54" x2="32" y2="54" stroke="#475569" stroke-width="1.8"/><circle cx="34" cy="54" r="2.5" fill="#E0F2FE"/><circle cx="46" cy="48" r="3" fill="#E0F2FE"/></svg>`;
        } else if (kind === 'conical_flask') {
          svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="liqC" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#6EE7B7"/><stop offset="100%" stop-color="#059669"/></linearGradient></defs><path d="M32 12 L48 12 L48 28 L64 62 Q66 68 59 68 L21 68 Q14 68 16 62 L32 28 Z" fill="#ECFDF5" stroke="#334155" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 47 L56 47 L63 62 Q64 66 59 66 L21 66 Q16 66 17 62 Z" fill="url(#liqC)" opacity="0.9"/><ellipse cx="40" cy="47" rx="16" ry="2.6" fill="#A7F3D0"/><rect x="30" y="10" width="20" height="4" rx="2" fill="#94A3B8"/><circle cx="36" cy="57" r="2.4" fill="#D1FAE5"/><circle cx="45" cy="54" r="1.8" fill="#D1FAE5"/></svg>`;
        } else {
          svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="liqV" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#C4B5FD"/><stop offset="100%" stop-color="#7C3AED"/></linearGradient></defs><rect x="34" y="8" width="12" height="6" rx="2" fill="#F59E0B" stroke="#78350F" stroke-width="1.5"/><path d="M35 14 L45 14 L45 36 A18 18 0 1 1 35 36 Z" fill="#F5F3FF" stroke="#334155" stroke-width="2.6" stroke-linejoin="round"/><path d="M24 52 A16.5 16.5 0 1 0 56 52 Z" fill="url(#liqV)" opacity="0.9"/><line x1="33" y1="26" x2="47" y2="26" stroke="#DC2626" stroke-width="2"/><circle cx="34" cy="46" r="2.5" fill="#EDE9FE" opacity="0.8"/></svg>`;
        }
        return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
      };

      drawer.open('bench_assist_pick', title, (body) => {
        const wrap = el('div', { class: 'study-fullscreen-wrap', style: 'gap:10px;' });
        const mult = isTeacherHost ? 1.25 : 1.0;
        const tiers = [
          {
            id: 'beaker',
            name: 'Beaker',
            diff: 'Basic',
            badgeCls: 'badge',
            xp: Math.round(20 * 1.0 * mult),
            coins: Math.round(10 * 1.0 * mult)
          },
          {
            id: 'conical_flask',
            name: 'Conical Flask',
            diff: 'Moderate',
            badgeCls: 'badge amber',
            xp: Math.round(20 * 1.5 * mult),
            coins: Math.round(10 * 1.5 * mult)
          },
          {
            id: 'volumetric_flask',
            name: 'Volumetric Flask',
            diff: 'Advanced',
            badgeCls: 'badge',
            xp: Math.round(20 * 2.0 * mult),
            coins: Math.round(10 * 2.0 * mult)
          }
        ];
        const grid = el('div', { class: 'apparatus-picker-grid' });
        for (const t of tiers) {
          grid.appendChild(
            el('button', {
              class: 'apparatus-pick-card',
              onClick: () => {
                chosenApparatus = t.id;
                done(t.id);
              }
            }, [
              el('span', { class: t.badgeCls, text: t.diff }),
              el('img', { src: makeApparatusSvg(t.id), alt: t.name, style: 'width:72px;height:72px;object-fit:contain;align-self:center;' }),
              el('strong', { text: t.name, style: 'font-size:13.5px;align-self:center;' }),
              el('div', { class: 'row', style: 'gap:4px;justify-content:center;flex-wrap:wrap;' }, [
                el('span', { class: 'badge', text: `+${t.xp} XP` }),
                el('span', { class: 'badge amber', text: `+${t.coins}` })
              ])
            ])
          );
        }
        wrap.appendChild(grid);
        body.appendChild(wrap);
      }, () => done(null), { ...drawerOpts, fullscreen: false, upperMid: true });
    });
    if (!chosenApparatus) return;
  }

  drawer.open('bench_assist', title, (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Preparing verified HKDSE Chemistry question…' }));
  }, null, drawerOpts);

  let revealedHints = [];
  let currentHintNumber = 0;
  const wrongChoices = new Set();
  let activePageIdx = 0;

  const renderAssist = (cur) => {
    document.activeElement?.blur?.();
    const figures = Array.isArray(cur.figures) ? cur.figures : (Array.isArray(cur.images) ? cur.images : []);
    const choiceFigures = cur.choiceFigures && typeof cur.choiceFigures === 'object' ? cur.choiceFigures : null;
    if (activePageIdx >= figures.length) activePageIdx = 0;
    const totalHints = cur.totalHints ?? 2;
    const statements = Array.isArray(cur.statements) ? cur.statements : [];
    const ar = cur.assertionReason && typeof cur.assertionReason === 'object' ? cur.assertionReason : null;

    drawer.open('bench_assist', title, (body) => {
      const shell = el('div', { class: 'mcq-native-shell' });
      body.appendChild(shell);

      // Prominent source & verification metadata bar
      shell.appendChild(
        el('div', { class: 'mcq-meta-bar' }, [
          cur.sourceLabel
            ? el('span', { class: 'mcq-source-pill' }, [svgIcon('flask', 14), `Source: ${cur.sourceLabel}`])
            : el('span', { class: 'mcq-source-pill', text: cur.unit || (isTeacherHost ? 'Teacher Lab' : 'Bench Assist') }),
          cur.verified
            ? el('span', { class: 'mcq-verified-pill' }, [svgIcon('check', 13), 'Verified HKDSE'])
            : null,
          el('span', {
            class: 'badge amber',
            text: cur.phase === 'extension' ? 'Bonus question' : isTeacherHost
              ? 'Paper 1B / 2 · Higher Rewards'
              : `Attempt #${(cur.trials || 0) + 1} · Host gets +20% bonus`
          })
        ])
      );

      if (cur.phase === 'main') {
        let submitting = false;
        const handleChoice = async (key) => {
          if (submitting) return;
          submitting = true;
          try {
            const res = await api.answerBenchAssist(visitId, cur.id, cur.rev, key);
            if (!res.correct) {
              wrongChoices.add(key);
              sound.playWrong();
              cinematic?.playCurious({ benchEntry, avatar: state?.playerAvatar });
              if (Array.isArray(res.hints) && res.hints.length > 0) {
                revealedHints = res.hints;
              } else if (res.hint) {
                revealedHints = [...revealedHints, res.hint];
              } else {
                revealedHints = [...revealedHints, 'Think about the reaction principle and try again!'];
              }
              currentHintNumber = res.hintNumber || Math.min(res.trials || 1, totalHints);
              showToast(`Not quite — Hint ${currentHintNumber} unlocked!`);
              renderAssist({ ...cur, rev: res.rev, trials: res.trials, totalHints: res.totalHints ?? totalHints });
              return;
            }
            sound.playCorrect(res.trials === 1 ? 2 : 1);
            cinematic?.playSuccess({ benchEntry, colorHex: '#41EECE', avatar: state?.playerAvatar });
            onCelebration?.('#41EECE');
            if (res.balance) await refreshUser();
            await onAssistDone?.(res.phase);

            if (res.phase === 'extension') {
              showToast(`Direct 1st-try! +${res.mol} CHEM coins · +${res.exp} EXP — Bonus question unlocked!`);
              renderAssist({ ...cur, rev: res.rev, phase: 'extension', originalStem: cur.stem, extensionChoices: res.extensionChoices, stem: res.stem, lastMol: res.mol, lastExp: res.exp });
            } else {
              drawer.open('bench_assist', title, (doneBody) => {
                const dw = el('div', { class: 'study-fullscreen-wrap' });
                dw.appendChild(
                  el('div', { class: 'card mcq-result-card is-correct', style: 'gap:10px;' }, [
                    el('div', { class: 'mcq-meta-bar' }, [
                      (res.sourceLabel || cur.sourceLabel)
                        ? el('span', { class: 'mcq-source-pill', text: `Source: ${res.sourceLabel || cur.sourceLabel}` })
                        : null,
                      el('span', { class: 'mcq-verified-pill' }, [svgIcon('check', 13), 'Solved'])
                    ]),
                    el('strong', { class: 'mcq-result-heading', text: 'Bench Assist Complete!' }),
                    res.explanation ? el('p', { text: res.explanation }) : null,
                    el('p', {
                      text: `Earned +${res.mol} CHEM coins and +${res.exp} EXP (Attempt #${res.trials}).`
                    }),
                    el('p', {
                      class: 'muted',
                      text: isTeacherHost
                        ? 'Great job solving the Teacher Lab’s verified HKDSE question!'
                        : `${hostName} now receives +20% extra reward on this experiment setup!`
                    })
                  ])
                );
                doneBody.appendChild(dw);
              }, null, drawerOpts);
            }
          } catch (err) {
            submitting = false;
            showToast(err.message);
          }
        };

        // Optional Context & Data Table Card (native game notebook style)
        if (cur.context || cur.table) {
          const ctxCard = el('div', { class: 'mcq-context-card' });
          if (cur.context) {
            ctxCard.appendChild(el('p', { class: 'mcq-context-text', text: cur.context }));
          }
          if (cur.table && Array.isArray(cur.table.headers) && Array.isArray(cur.table.rows)) {
            const tableWrap = el('div', { class: 'mcq-table-wrap' }, [
              el('table', { class: 'mcq-data-table' }, [
                el('thead', {}, [
                  el('tr', {}, cur.table.headers.map((h) => el('th', { text: String(h) })))
                ]),
                el('tbody', {}, cur.table.rows.map((row) =>
                  el('tr', {}, row.map((cell) => el('td', { text: String(cell) })))
                ))
              ])
            ]);
            ctxCard.appendChild(tableWrap);
          }
          shell.appendChild(ctxCard);
        }

        // Optional Visuals / Stem & Diagram Clips (ASTRA 6.3 cropped pages in order)
        const pagesList = Array.isArray(cur.pages) && cur.pages.length > 0
          ? cur.pages
          : figures.map((url, idx) => ({ url, label: figures.length > 1 ? `Diagram ${idx + 1}` : 'Reference Diagram' }));

        if (pagesList.length > 0 || cur.reference?.url) {
          const figCard = el('div', { class: 'mcq-diagram-card' }, [
            el('div', { class: 'mcq-figure-toolbar' }, [
              el('span', { class: 'mcq-diagram-label', text: pagesList[0]?.label || 'Question Visuals' }),
              el('div', { class: 'row', style: 'gap:6px;' }, [
                cur.reference?.url
                  ? el('button', {
                      class: 'btn',
                      style: 'min-height:30px;padding:3px 11px;font-size:12px;',
                      text: cur.reference.label || 'Periodic Table',
                      onClick: () => openMcqLightbox(cur.reference.url, cur.reference.label || 'Periodic Table')
                    })
                  : null,
                pagesList.length > 0
                  ? el('button', {
                      class: 'btn',
                      style: 'min-height:30px;padding:3px 11px;font-size:12px;',
                      text: 'Zoom',
                      onClick: () => openMcqLightbox(pagesList[0].url, cur.sourceLabel)
                    })
                  : null
              ])
            ]),
            ...pagesList.map((pg) =>
              el('div', {
                class: 'mcq-diagram-frame',
                title: 'Tap to enlarge',
                onClick: () => openMcqLightbox(pg.url, pg.label || cur.sourceLabel)
              }, [
                el('img', {
                  class: 'mcq-diagram-img',
                  src: pg.url,
                  alt: pg.label || 'Chemistry question visual'
                })
              ])
            )
          ]);
          shell.appendChild(figCard);
        }

        // Native Question Stem Card (+ optional (1)(2)(3) statements or Assertion–Reason boxes)
        const stemChildren = [el('strong', { class: 'mcq-stem-text', text: cur.stem })];
        if (ar) {
          stemChildren.push(
            el('div', { class: 'mcq-ar-grid' }, [
              el('div', { class: 'mcq-ar-box' }, [
                el('span', { class: 'mcq-ar-label', text: '1st Statement' }),
                el('p', { text: ar.statement1 })
              ]),
              el('div', { class: 'mcq-ar-box' }, [
                el('span', { class: 'mcq-ar-label', text: '2nd Statement' }),
                el('p', { text: ar.statement2 })
              ])
            ])
          );
        } else if (statements.length > 0) {
          stemChildren.push(
            el('div', { class: 'mcq-statements-list' }, statements.map((st, idx) =>
              el('div', { class: 'mcq-statement-row' }, [
                el('span', { class: 'mcq-statement-num', text: `(${idx + 1})` }),
                el('span', { text: st })
              ])
            ))
          );
        }
        shell.appendChild(el('div', { class: 'mcq-stem-card' }, stemChildren));

        // Optional choiceHeading image (e.g., table column headers above A–D image rows)
        if (cur.choiceHeading?.url) {
          shell.appendChild(
            el('img', {
              class: 'mcq-choice-heading-img',
              src: cur.choiceHeading.url,
              alt: 'Choice column headings'
            })
          );
        }

        // Native Interactive Choice Cards (A/B/C/D never shuffled; single column preserves aspect ratio)
        const choiceImgs = cur.choiceImages && typeof cur.choiceImages === 'object' ? cur.choiceImages : null;
        if (choiceImgs || choiceFigures) {
          const choiceList = el('div', { class: 'mcq-choice-list' });
          for (const key of ['A', 'B', 'C', 'D']) {
            const isWrong = wrongChoices.has(key);
            const cObj = choiceImgs?.[key];
            const imgUrl = cObj?.url || choiceFigures?.[key];
            const printedLetter = Boolean(cObj?.printedLetter);
            choiceList.appendChild(
              el('button', {
                class: `btn choice-btn mcq-choice-img-btn ${isWrong ? 'wrong-tried' : ''}`,
                'aria-label': `${key}. ${cur.choices?.[key] || `Option ${key}`}`,
                onClick: () => handleChoice(key)
              }, [
                printedLetter ? null : el('span', { class: 'mcq-choice-pill', text: key }),
                el('img', {
                  class: 'mcq-visual-choice-img',
                  src: imgUrl,
                  alt: cur.choices?.[key] || `Choice ${key}`
                })
              ])
            );
          }
          shell.appendChild(choiceList);
        } else {
          const choiceList = el('div', { class: 'mcq-choice-list' });
          for (const [key, text] of Object.entries(cur.choices || {})) {
            const isWrong = wrongChoices.has(key);
            choiceList.appendChild(
              el('button', {
                class: `btn choice-btn mcq-native-choice ${isWrong ? 'wrong-tried mcq-opt-wrong' : ''}`,
                onClick: () => handleChoice(key)
              }, [
                el('span', { class: 'mcq-choice-pill', text: key }),
                el('span', { class: 'mcq-choice-text', text: String(text) })
              ])
            );
          }
          shell.appendChild(choiceList);
        }

        // Progressive prepared hint panel (only shown after failed attempt; 1st wrong -> Hint 1, 2nd wrong -> Hint 2)
        if (revealedHints.length > 0) {
          const hCard = el('div', { class: 'mcq-hints-card' }, [
            el('div', { class: 'mcq-hint-head' }, [
              el('span', { text: 'Prepared Hints' }),
              el('span', { class: 'badge amber', text: `Hint ${revealedHints.length} of ${Math.max(revealedHints.length, totalHints)}` })
            ]),
            ...revealedHints.map((hTxt, idx) =>
              el('div', { class: 'mcq-hint-item' }, [
                el('strong', { text: `Hint ${idx + 1}: ` }),
                el('span', { text: hTxt })
              ])
            )
          ]);
          shell.appendChild(hCard);
          requestAnimationFrame(() => hCard.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
        }
      } else if (cur.phase === 'extension' && cur.extensionChoices) {
        shell.appendChild(
          el('div', {
            style: 'background:linear-gradient(135deg,#059669,#10B981);color:#fff;padding:10px 14px;border-radius:12px;font-weight:800;font-size:13.5px;display:flex;align-items:center;gap:8px;box-shadow:0 4px 12px rgba(16,185,129,0.28);'
          }, [svgIcon('check', 16), el('span', { text: 'Question 1 Correct! Bonus Follow-Up Question' })])
        );
        shell.appendChild(el('div', { class: 'mcq-stem-card' }, [
          el('strong', { text: 'Follow-Up Question' }),
          el('p', { class: 'muted', text: `Your main reward is secured. Solve this follow-up for bonus XP & CHEM coins (${cur.difficulty || 'Basic'}).` }),
          el('h3', { text: cur.stem })
        ]));
        const choices = el('div', { class: 'mcq-choice-list mcq-fresh-choices' });
        setTimeout(() => choices.classList.remove('mcq-fresh-choices'), 160);
        shell.appendChild(choices);
        let locked = false;
        const btnByKey = new Map();
        for (const [key, label] of Object.entries(cur.extensionChoices)) {
          const btn = el('button', {
            class: 'btn choice-btn mcq-native-choice',
            onClick: async () => {
              if (locked) return;
              locked = true;
              btn.blur?.();
              for (const b of choices.children) b.disabled = true;
              let res;
              try {
                res = await api.submitBenchAssistExtension(visitId, cur.id, cur.rev, key);
              } catch (err) {
                locked = false;
                for (const b of choices.children) b.disabled = false;
                showToast(err.message);
                return;
              }
              if (res.correct) {
                btn.classList.add('mcq-opt-correct');
              } else {
                btn.classList.add('mcq-opt-wrong');
                btnByKey.get(res.answer)?.classList.add('mcq-opt-correct');
              }
              const feedback = el('div', {
                class: `card mcq-result-card ${res.correct ? 'is-correct' : 'is-wrong'}`,
                role: 'status',
                style: 'overflow-wrap:anywhere'
              }, [
                el('div', { class: 'mcq-result-banner' }, [
                  svgIcon(res.correct ? 'check' : 'x', 16),
                  el('strong', { text: res.correct ? `Correct! +${res.mol} CHEM coins` : `Wrong (${key}) · Answer is ${res.answer}` })
                ]),
                el('p', { style: 'margin:0;font-weight:700;', text: `${res.answer}. ${cur.extensionChoices[res.answer] || ''}` }),
                el('strong', { text: 'Worked explanation' }),
                el('p', { style: 'margin:0;', text: res.reference })
              ]);
              shell.appendChild(feedback);
              if (res.bonusGift) {
                const giftModal = el('div', {
                  class: 'card',
                  style: 'background:linear-gradient(135deg,#ECFDF5,#D1FAE5);border:2px solid #10B981;box-shadow:0 10px 26px rgba(16,185,129,0.28);gap:8px;text-align:center;animation:pulse 0.8s ease;'
                }, [
                  el('div', { style: 'display:flex;justify-content:center;align-items:center;width:46px;height:46px;margin:0 auto;border-radius:14px;background:#059669;color:#ffffff;' }, [svgIcon('gift', 24)]),
                  el('strong', { style: 'color:#065F46;font-size:16px;', text: `Green Gift Box · ${res.bonusGift.title || 'Bonus Lab Gift!'}` }),
                  el('div', { style: 'font-weight:800;color:#047857;font-size:14px;', text: res.bonusGift.rewardLabel }),
                  el('p', { style: 'margin:0;font-size:13px;color:#064E3B;', text: res.bonusGift.message }),
                  el('button', {
                    class: 'btn primary',
                    style: 'align-self:center;min-height:36px;padding:6px 18px;background:#059669;',
                    text: 'Claim Green Gift',
                    onClick: () => {
                      giftModal.style.opacity = '0.7';
                      showToast(`Claimed Green Gift: ${res.bonusGift.rewardLabel}!`);
                      onCelebration?.('#10B981');
                    }
                  })
                ]);
                shell.appendChild(giftModal);
              }
              feedback.scrollIntoView({ block: 'nearest' });
              if (res.correct) { sound.playCorrect(3); onCelebration?.('#FFD464'); }
              else sound.playWrong();
              await onAssistDone?.('done');
              if (res.balance) await refreshUser();
            }
          }, [el('span', { class: 'mcq-choice-pill', text: key }), el('span', { class: 'mcq-choice-text', text: label })]);
          btnByKey.set(key, btn);
          choices.appendChild(btn);
        }
      } else if (cur.phase === 'extension') {
        shell.appendChild(
          el('div', { class: 'card', style: 'background:#ecfdf5;' }, [
            el('strong', { text: 'Direct 1st-Try Bonus Unlocked!' }),
            el('p', { class: 'muted', text: `Already earned +${cur.lastMol || 0} CHEM coins · +${cur.lastExp || 0} EXP. Complete this thought-sequence question for extra CHEM coins!` })
          ])
        );
        shell.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));
        const ta = el('textarea', {
          class: 'textarea',
          maxlength: '600',
          placeholder: 'Explain the reasoning sequence clearly to earn bonus CHEM coins…'
        });
        shell.appendChild(ta);
        shell.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'muted', text: isTeacherHost ? 'Up to +8 bonus CHEM coins' : 'Up to +4 bonus CHEM coins' }),
            el('button', {
              class: 'btn primary',
              text: 'Submit Bonus Explanation',
              onClick: async () => {
                try {
                  const res = await api.submitBenchAssistExtension(visitId, cur.id, cur.rev, ta.value);
                  if (res.balance) await refreshUser();
                  if (res.mol > 0) {
                    sound.playCorrect(3);
                    onCelebration?.('#FFD464');
                  }
                  drawer.open('bench_assist', title, (doneBody) => {
                    doneBody.appendChild(
                      el('div', { class: 'row' }, [
                        el('span', { class: 'badge', text: `Key Points Hit: ${res.percent}%` }),
                        el('span', { class: 'badge amber', text: `Bonus +${res.mol} CHEM coins` })
                      ])
                    );
                    doneBody.appendChild(
                      el('div', { class: 'card' }, [
                        el('strong', { text: 'Model Thought Sequence' }),
                        el('p', { text: res.reference })
                      ])
                    );
                  }, null, drawerOpts);
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      }
    }, null, drawerOpts);
  };

  try {
    const assist = await api.startBenchAssist(visitId, benchExp.id, chosenApparatus || 'beaker');
    renderAssist(assist);
  } catch (err) {
    const msg = String(err.message || '');
    const isEnergy = msg.includes('NO_ASSIST_ENERGY') || msg.toLowerCase().includes('energy');
    const isTeacherLim = msg.includes('DAILY_TEACHER_VISIT_LIMIT') || msg.toLowerCase().includes('teacher');
    const isCooldown = msg.includes('ASSIST_COOLDOWN') || msg.toLowerCase().includes('cooldown');
    const cdSec = Number(err.data?.nextAssistSec || 0);
    const cdText = cdSec > 0 ? `${Math.floor(cdSec / 60)}m ${cdSec % 60}s` : '30m';
    const actions = [];
    if (isEnergy) {
      const nextSec = state?.boot?.me?.assistEnergyNextSec || 1800;
      const cost = Math.max(1, Math.min(3, Math.ceil(nextSec / 600)));
      actions.push(
        el('button', {
          class: 'btn primary',
          style: 'min-height:44px;display:flex;align-items:center;justify-content:center;gap:6px;',
          onClick: async () => {
            try {
              const r = await api.refillAssistEnergy();
              showToast(`+1 Assist Energy (${r.energy}/${r.max}) for ${r.cost} coins!`);
              await refreshUser();
              const retry = await api.startBenchAssist(visitId, benchExp.id, chosenApparatus || 'beaker');
              renderAssist(retry);
            } catch (e2) {
              showToast(e2.message);
            }
          }
        }, [svgIcon('zap', 15), `Refill +1 Energy (`, chemCoinIcon(14), `${cost})`])
      );
      if ((state?.inventory || []).some((inv) => inv.item_id === 'skill_assist_energy')) {
        actions.push(
          el('button', {
            class: 'btn amber',
            style: 'min-height:42px;',
            text: 'Use Assist Energy Drink (+2)',
            onClick: async () => {
              try {
                await api.useSkillCard('skill_assist_energy');
                await refreshUser();
                const retry = await api.startBenchAssist(visitId, benchExp.id, chosenApparatus || 'beaker');
                renderAssist(retry);
              } catch (e2) {
                showToast(e2.message);
              }
            }
          })
        );
      }
    }
    openLimitNoticeModal({
      drawer,
      drawerName: 'bench_assist',
      title: isEnergy ? 'Out of Assist Energy!' : isTeacherLim ? 'Daily Teacher Assist Done' : isCooldown ? 'Re-Assist Cooldown' : 'Assist Limit Reached',
      subtitle: isEnergy
        ? 'Your 4/4 Assist Energy recovers +1 every 30 minutes, or refill instantly with CHEM coins.'
        : isTeacherLim
          ? `You have already assisted the Teacher’s main bench today (1/1). Resets at 06:00 HKT${cdSec > 0 ? ` (in ${cdText})` : ''}!`
          : isCooldown
            ? `You recently assisted this setup. You can re-assist it in ${cdText}!`
            : (msg || 'You have already assisted this setup.'),
      badgeText: isEnergy ? '0 / 4 Energy · +1 every 30m' : isTeacherLim ? 'Teacher · Resets 06:00 HKT' : isCooldown ? `Re-assist in ${cdText}` : 'Limit Reached',
      iconName: isEnergy ? 'zap' : 'award',
      accent: isEnergy ? 'sky' : 'amber',
      actions
    });
  }
}

export async function openQuestionHistoryDrawer({ drawer, showToast }) {
  const opts = { fullscreen: true, questionMode: true, wide: true };
  let activeTopic = 'all';
  let activeDiff = 'all';
  let activePage = 1;

  const loadAndRender = async () => {
    drawer.open('question_history', 'My Answered Questions & Solutions', (body) => {
      body.appendChild(el('p', { class: 'muted', text: 'Loading your study history…' }));
    }, null, opts);

    try {
      const data = await api.getQuestionHistory({
        topic: activeTopic,
        difficulty: activeDiff,
        page: activePage,
        pageSize: 15
      });
      drawer.open('question_history', 'My Answered Questions & Solutions', (body) => {
        const wrap = el('div', { class: 'mcq-native-shell', style: 'gap:12px;' });
        body.appendChild(wrap);

        const topicRow = el('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px;' });
        const makeTopicBtn = (val, label) => el('button', {
          class: `btn ${activeTopic === val ? 'primary' : ''}`,
          style: 'min-height:32px;padding:4px 10px;font-size:12px;',
          text: label,
          onClick: () => {
            activeTopic = val;
            activePage = 1;
            loadAndRender();
          }
        });
        topicRow.appendChild(makeTopicBtn('all', 'All Topics'));
        for (const t of data.topics || []) {
          topicRow.appendChild(makeTopicBtn(t.topic, `${t.topic} (${t.count})`));
        }
        wrap.appendChild(topicRow);

        const diffRow = el('div', { class: 'row', style: 'flex-wrap:wrap;gap:6px;align-items:center;' });
        for (const d of ['all', 'Basic', 'Moderate', 'Advanced']) {
          diffRow.appendChild(
            el('button', {
              class: `btn ${activeDiff === d ? 'primary' : ''}`,
              style: 'min-height:30px;padding:3px 10px;font-size:12px;',
              text: d === 'all' ? 'All Levels' : d,
              onClick: () => {
                activeDiff = d;
                activePage = 1;
                loadAndRender();
              }
            })
          );
        }
        diffRow.appendChild(el('span', { class: 'muted', style: 'margin-left:auto;font-size:12px;', text: `${data.total} answered` }));
        wrap.appendChild(diffRow);

        if (!data.items || data.items.length === 0) {
          wrap.appendChild(
            el('div', { class: 'card' }, [
              el('strong', { text: 'No answered questions in this filter yet' }),
              el('p', { class: 'muted', text: 'Complete Daily Practice or Assist a classmate’s experiment bench to build your personal revision log!' })
            ])
          );
          return;
        }

        for (const item of data.items) {
          const det = item.detail || {};
          const card = el('div', { class: 'card', style: 'gap:8px;' });
          card.appendChild(
            el('div', { class: 'row', style: 'justify-content:space-between;flex-wrap:wrap;' }, [
              el('div', { class: 'row', style: 'gap:6px;flex-wrap:wrap;' }, [
                el('span', { class: 'badge', text: item.topic }),
                el('span', { class: 'badge amber', text: item.difficulty }),
                item.apparatus ? el('span', { class: 'badge', text: item.apparatus.replace('_', ' ') }) : null,
                det.sourceLabel ? el('span', { class: 'mcq-source-pill', text: det.sourceLabel }) : null
              ]),
              el('span', {
                class: 'badge',
                text: `+${item.xp_awarded} XP · +${item.tokens_awarded} Coins`
              })
            ])
          );
          if (det.stem) {
            card.appendChild(el('strong', { text: det.stem }));
          }
          if (Array.isArray(det.figures) && det.figures.length > 0) {
            const figWrap = el('div', { class: 'row', style: 'flex-wrap:wrap;gap:8px;' });
            for (const url of det.figures) {
              figWrap.appendChild(el('img', { src: url, alt: 'Question diagram', style: 'max-width:100%;max-height:220px;border-radius:8px;border:1px solid var(--border);' }));
            }
            card.appendChild(figWrap);
          }
          if (det.choices && Object.keys(det.choices).length > 0) {
            const chList = el('div', { style: 'display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:6px;' });
            for (const [k, v] of Object.entries(det.choices)) {
              const isAns = k === det.answer;
              chList.appendChild(
                el('div', {
                  style: `padding:6px 9px;border-radius:8px;border:1px solid ${isAns ? '#267f68' : 'var(--border)'};background:${isAns ? '#d2efe4' : '#fff'};font-size:13px;font-weight:${isAns ? '700' : '500'};`,
                  text: `${k}. ${v}${isAns ? ' (Correct Answer)' : ''}`
                })
              );
            }
            card.appendChild(chList);
          }
          if (Array.isArray(det.hints) && det.hints.length > 0) {
            card.appendChild(
              el('div', { style: 'background:#fef3c7;padding:8px 10px;border-radius:8px;font-size:12.5px;' }, [
                el('strong', { text: 'Hints: ' }),
                el('span', { text: det.hints.join(' | ') })
              ])
            );
          }
          if (det.solution) {
            card.appendChild(
              el('div', { style: 'background:#ecfdf5;padding:8px 10px;border-radius:8px;font-size:13px;' }, [
                el('strong', { text: 'Worked Explanation: ' }),
                el('span', { text: det.solution })
              ])
            );
          }
          if (det.extension?.stem) {
            card.appendChild(
              el('div', { style: 'background:#eff6ff;padding:8px 10px;border-radius:8px;font-size:12.5px;' }, [
                el('strong', { text: 'Follow-up Question: ' }),
                el('span', { text: `${det.extension.stem} (Answer: ${det.extension.answer || 'See solution'})` })
              ])
            );
          }
          wrap.appendChild(card);
        }

        if (data.totalPages > 1) {
          wrap.appendChild(
            el('div', { class: 'row', style: 'justify-content:center;gap:10px;margin-top:8px;' }, [
              el('button', {
                class: 'btn',
                disabled: data.page <= 1,
                text: 'Previous',
                onClick: () => { activePage = Math.max(1, data.page - 1); loadAndRender(); }
              }),
              el('span', { class: 'muted', text: `Page ${data.page} / ${data.totalPages}` }),
              el('button', {
                class: 'btn',
                disabled: data.page >= data.totalPages,
                text: 'Next',
                onClick: () => { activePage = Math.min(data.totalPages, data.page + 1); loadAndRender(); }
              })
            ])
          );
        }
      }, null, opts);
    } catch (err) {
      showToast?.(err.message);
    }
  };

  await loadAndRender();
}
