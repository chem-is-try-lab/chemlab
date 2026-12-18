import { api } from './api.js';
import { el } from './drawer.js';
import { svgIcon } from './icons.js';
import { sound } from './sound.js';
import { matchVideoForTopic, openVideoTheater } from './videos.js';

const MASCOT_CHEERS = [
  'Crisp reasoning! Keep that streak burning!',
  'Chem Lab Wizard! Watch the atoms click together!',
  'First-try accuracy unlocks bonus coins!'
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
        ? 'Bonus round! Include key DSE marking terms for +1 to +2 extra coins.'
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
    cinematic: Boolean(benchEntry),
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
        if (cur.phase === 'empty') {
          body.appendChild(buildMascotBanner('main', 0, 'Great job finishing every available main question!'));
          body.appendChild(
            el('div', { class: 'card' }, [
              el('strong', { text: 'All available main questions completed!' }),
              el('p', {
                class: 'muted',
                text: 'Check back when your teacher adds more questions, or watch studio experiment videos and challenge classmates.'
              }),
              el('button', {
                class: 'btn amber',
                onClick: () => openVideoTheater({ drawer, initialId: 'flame_test', showToast })
              }, [svgIcon('video', 16), ' Watch Experiment Videos'])
            ])
          );
          return;
        }

        const prevLevel = state.boot?.me?.level || 1;
        const combo = state.combo || 0;
        const videoId = matchVideoForTopic(`${cur.unit || ''} ${cur.stem || ''}`);

        const phaseLabel =
          cur.phase === 'main'
            ? `Main · Attempt #${cur.trial || 1}`
            : cur.phase === 'concept'
              ? 'Concept Check (solve to retry main)'
              : 'Extension Thinking (bonus coins)';

        body.appendChild(buildProgressBar(cur.phase));
        body.appendChild(
          el('div', { class: 'row' }, [
            el('div', { class: 'row', style: 'gap:6px;' }, [
              el('span', { class: 'badge', text: cur.unit || 'DSE Chemistry' }),
              el('span', { class: 'badge amber', text: phaseLabel })
            ]),
            el('button', {
              class: 'tab-btn',
              style: 'min-height:34px;padding:4px 10px;font-size:12px;',
              onClick: () => {
                sound.playClick();
                openVideoTheater({ drawer, initialId: videoId, showToast });
              }
            }, [svgIcon('video', 14), ' Watch Experiment Video'])
          ])
        );

        body.appendChild(buildMascotBanner(cur.phase, combo));
        body.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));

        if (cur.hint) {
          body.appendChild(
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
              body.appendChild(bar);
            }
            body.appendChild(skillTipBox);
          }

          const choicesWrap = el('div', { style: 'display:flex;flex-direction:column;gap:8px;' });
          for (const [key, text] of Object.entries(cur.choices || {})) {
            choicesWrap.appendChild(
              el('button', {
                class: 'btn choice-btn',
                text: `${key}. ${text}`,
                onClick: async () => {
                  try {
                    const res = await api.submitAnswer(cur.id, cur.rev, cur.phase, key);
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

                    if (res.phase === 'done') {
                      if (res.correct) onCelebration?.('#41EECE');
                      showDone(body, res);
                    } else if (res.phase === 'extension') {
                      onCelebration?.('#41EECE');
                      showToast(`First-try correct! +${res.token} Coins · +${res.exp} EXP`);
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
                  } catch (err) {
                    showToast(err.message);
                  }
                }
              })
            );
          }
          body.appendChild(choicesWrap);
        } else if (cur.phase === 'extension') {
          const ta = el('textarea', {
            class: 'textarea',
            maxlength: '600',
            placeholder: 'Write your chemistry explanation (max 600 chars, or submit blank to view the model answer)'
          });
          body.appendChild(ta);
          body.appendChild(
            el('div', { class: 'row' }, [
              el('span', { class: 'muted', text: '≥80% = +2 Coins · ≥50% = +1 Coin' }),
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
    body.appendChild(buildProgressBar('extension'));
    body.appendChild(buildMascotBanner('main', state.combo || 1, 'Question Complete! Ready for the next challenge?'));
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: 'Question Complete!' }),
        el('p', { text: `Rewards earned: +${res.token || 0} Element Coins, +${res.exp || 0} EXP` })
      ])
    );
    body.appendChild(
      el('div', { class: 'row' }, [
        el('button', {
          class: 'btn primary',
          text: 'Next Question',
          onClick: triggerNextQuestion
        }),
        el('button', {
          class: 'btn',
          onClick: () => openVideoTheater({ drawer, initialId: matchVideoForTopic(`${run.unit || ''} ${run.stem || ''}`), showToast })
        }, [svgIcon('video', 15), ' Watch Lab Video'])
      ])
    );
  };

  const showExtensionResult = (body, res) => {
    body.innerHTML = '';
    body.appendChild(
      el('div', { class: 'row' }, [
        el('span', { class: 'badge', text: `Key Points Hit: ${res.percent}%` }),
        el('span', { class: 'badge amber', text: `Extension Bonus +${res.token} Coins` })
      ])
    );
    body.appendChild(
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
    body.appendChild(list);
    body.appendChild(
      el('button', {
        class: 'btn primary',
        text: 'Continue to Next Question',
        onClick: triggerNextQuestion
      })
    );
  };

  render(run);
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
  drawer.open('visit_challenge', `${hostName}'s Challenge`, (body) => {
    body.appendChild(el('p', { class: 'muted', text: 'Loading challenge…' }));
  });
  try {
    const ch = await api.startVisitChallenge(visitId);
    drawer.open('visit_challenge', `${hostName}'s Challenge`, (body) => {
      body.appendChild(
        el('div', { class: 'row' }, [
          el('span', { class: 'badge', text: ch.unit || 'Visit Challenge' }),
          el('span', { class: 'badge amber', text: '1 attempt per visit · +3 EXP (up to 3 hosts/day)' })
        ])
      );
      body.appendChild(el('div', { class: 'card' }, [el('strong', { text: ch.stem })]));
      for (const [key, text] of Object.entries(ch.choices || {})) {
        body.appendChild(
          el('button', {
            class: 'btn choice-btn',
            text: `${key}. ${text}`,
            onClick: async () => {
              try {
                const res = await api.submitAnswer(ch.id, ch.rev, 'visit', key);
                if (res.balance) await refreshUser();
                if (res.correct) {
                  state?.room?.cinematic?.playSuccess({ colorHex: '#FFAE54', avatar: state?.playerAvatar });
                  onCelebration?.('#FFAE54');
                } else {
                  state?.room?.cinematic?.playCurious({ avatar: state?.playerAvatar });
                }
                body.innerHTML = '';
                body.appendChild(
                  el('div', { class: 'card' }, [
                    el('strong', { text: res.correct ? 'Challenge Cleared!' : 'Not quite — try again on your next visit!' }),
                    el('p', {
                      text: res.correct
                        ? res.exp > 0
                          ? `Earned +${res.exp} EXP!`
                          : 'You already earned today’s visit EXP for this host or reached the 3-host daily cap.'
                        : 'This visit challenge has ended.'
                    })
                  ])
                );
              } catch (err) {
                showToast(err.message);
              }
            }
          })
        );
      }
    });
  } catch (err) {
    drawer.open('visit_challenge', `${hostName}'s Challenge`, (body) => {
      body.appendChild(el('p', { text: err.message }));
    });
  }
}
