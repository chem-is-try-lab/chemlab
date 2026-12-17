import { api } from './api.js';
import { el } from './drawer.js';

export async function openStudyDrawer({ drawer, state, refreshUser, showToast }) {
  drawer.open('study', '化學練習室', (body) => {
    body.appendChild(el('p', { class: 'muted', text: '載入題目中…' }));
  });

  try {
    const run = await api.startRun();
    renderRunInDrawer({ drawer, state, run, refreshUser, showToast });
  } catch (err) {
    drawer.open('study', '化學練習室', (body) => {
      body.appendChild(el('p', { text: err.message }));
    });
  }
}

function renderRunInDrawer({ drawer, state, run, refreshUser, showToast }) {
  const skillTipBox = el('div', { class: 'card', hidden: true });

  const render = (cur) => {
    drawer.open('study', '化學練習室', (body) => {
      if (cur.phase === 'empty') {
        body.appendChild(el('div', { class: 'card' }, [
          el('strong', { text: '已完成現有題庫的所有主線題目！' }),
          el('p', { class: 'muted', text: '待老師匯入更多題目後即可繼續練習，也可先進行模擬實驗或探訪同學。' })
        ]));
        return;
      }

      const phaseLabel =
        cur.phase === 'main'
          ? `主線題 · 第 ${cur.trial || 1} 次作答`
          : cur.phase === 'concept'
            ? '概念釐清（答對即可重試主線題）'
            : '延伸思考（首答獎勵加碼）';

      body.appendChild(
        el('div', { class: 'row' }, [
          el('span', { class: 'badge', text: cur.unit || 'DSE 化學' }),
          el('span', { class: 'badge amber', text: phaseLabel })
        ])
      );

      body.appendChild(el('div', { class: 'card' }, [el('strong', { text: cur.stem })]));

      if (cur.hint) {
        body.appendChild(
          el('div', { class: 'card', style: 'background:#fdecd8;' }, [
            el('strong', { text: '提示：' }),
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
            const labelMap = { hint: '概念提示卡', formula: '公式卡', unit: '單位換算卡' };
            const bar = el('div', { class: 'row' }, [
              el('span', { class: 'muted', text: '可用技能卡：' }),
              ...[...grouped.values()].map((inv) =>
                el('button', {
                  class: 'tab-btn',
                  text: labelMap[inv.item_id],
                  onClick: async () => {
                    try {
                      const res = await api.useSkill(cur.id, inv.id, cur.rev);
                      const msg = res.hint || res.formula || res.unitNote;
                      skillTipBox.innerHTML = '';
                      skillTipBox.appendChild(el('strong', { text: `${labelMap[inv.item_id]}：` }));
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
                  if (res.balance) await refreshUser();
                  if (res.phase === 'done') {
                    showDone(body, res);
                  } else if (res.phase === 'extension') {
                    showToast(`首答成功！+${res.token} 幣 · +${res.exp} EXP`);
                    render({ ...cur, ...res });
                  } else if (cur.phase === 'main' && !res.correct) {
                    showToast('先來做一題概念提示題吧！');
                    render({ ...cur, ...res, hint: null });
                  } else if (cur.phase === 'concept' && res.correct) {
                    showToast('概念正確，回到原題再試一次！');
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
          placeholder: '寫下化學推理解釋（最多 600 字；亦可留空提交以查看參考解析）'
        });
        body.appendChild(ta);
        body.appendChild(
          el('div', { class: 'row' }, [
            el('span', { class: 'muted', text: '達 80% +2 幣 · 達 50% +1 幣' }),
            el('button', {
              class: 'btn primary',
              text: '提交延伸作答',
              onClick: async () => {
                try {
                  const res = await api.submitExtension(cur.id, cur.rev, ta.value);
                  if (res.balance) await refreshUser();
                  showExtensionResult(body, res);
                } catch (err) {
                  showToast(err.message);
                }
              }
            })
          ])
        );
      }
    });
  };

  const showDone = (body, res) => {
    body.innerHTML = '';
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: '作答完成！' }),
        el('p', { text: `獲得獎勵：+${res.token || 0} 元素幣、+${res.exp || 0} EXP` })
      ])
    );
    body.appendChild(
      el('button', {
        class: 'btn primary',
        text: '下一題',
        onClick: () => openStudyDrawer({ drawer, state, refreshUser, showToast })
      })
    );
  };

  const showExtensionResult = (body, res) => {
    body.innerHTML = '';
    body.appendChild(
      el('div', { class: 'row' }, [
        el('span', { class: 'badge', text: `重點命中率 ${res.percent}%` }),
        el('span', { class: 'badge amber', text: `延伸獎勵 +${res.token} 元素幣` })
      ])
    );
    body.appendChild(
      el('div', { class: 'card' }, [
        el('strong', { text: '參考解析' }),
        el('p', { text: res.reference })
      ])
    );
    const list = el('div', { style: 'display:flex;flex-direction:column;gap:6px;' });
    for (const [label, hit] of res.points || []) {
      list.appendChild(
        el('div', { class: `rubric-item ${hit ? 'hit' : ''}` }, [
          el('span', { text: label }),
          el('span', { text: hit ? '命中 ✓' : '未命中' })
        ])
      );
    }
    body.appendChild(list);
    body.appendChild(
      el('button', {
        class: 'btn primary',
        text: '繼續下一題',
        onClick: () => openStudyDrawer({ drawer, state, refreshUser, showToast })
      })
    );
  };

  render(run);
}

export async function openVisitChallengeDrawer({ drawer, visitId, hostName, refreshUser, showToast }) {
  drawer.open('visit_challenge', `${hostName} 的小挑戰`, (body) => {
    body.appendChild(el('p', { class: 'muted', text: '載入題目中…' }));
  });
  try {
    const ch = await api.startVisitChallenge(visitId);
    drawer.open('visit_challenge', `${hostName} 的小挑戰`, (body) => {
      body.appendChild(el('div', { class: 'row' }, [
        el('span', { class: 'badge', text: ch.unit || '探訪挑戰' }),
        el('span', { class: 'badge amber', text: '每訪限答一次 · 答對 +3 EXP（每日最多 3 位場主）' })
      ]));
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
                body.innerHTML = '';
                body.appendChild(
                  el('div', { class: 'card' }, [
                    el('strong', { text: res.correct ? '挑戰成功！' : '答錯了，下次再來挑戰！' }),
                    el('p', {
                      text: res.correct
                        ? res.exp > 0
                          ? `獲得 +${res.exp} EXP！`
                          : '你今天已獲得此場主或今日上限 (3 位) 的探訪 EXP。'
                        : '本次探訪挑戰結束。'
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
    drawer.open('visit_challenge', `${hostName} 的小挑戰`, (body) => {
      body.appendChild(el('p', { text: err.message }));
    });
  }
}
