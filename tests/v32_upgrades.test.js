import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('v32 fixes: cutaway/normal pickWallPoint, visit banner divider+Home, bottom-right chat, no self-study click, Green Gift Box', () => {
  const roomJs = readFileSync(new URL('../client/src/room.js', import.meta.url), 'utf8');
  const mainJs = readFileSync(new URL('../client/src/main.js', import.meta.url), 'utf8');
  const studyJs = readFileSync(new URL('../client/src/study.js', import.meta.url), 'utf8');
  const css = readFileSync(new URL('../client/src/styles.css', import.meta.url), 'utf8');
  const visitsJs = readFileSync(new URL('../server/routes/visits.js', import.meta.url), 'utf8');

  assert.match(roomJs, /this\.raycaster\.ray\.direction\.dot\(entry\.plane\.normal\) >= -0\.05/);
  assert.match(roomJs, /hideBack.*hideLeft.*hideRight/);

  assert.match(mainJs, /visit-banner-scroll/);
  assert.match(mainJs, /visit-banner-divider/);
  assert.match(mainJs, /visit-banner-home-btn/);
  assert.doesNotMatch(mainJs, /visit-home-fab/);
  assert.match(mainJs, /finish-preview-sticky/);
  assert.doesNotMatch(mainJs, /else if \(!state\.visiting\) \{\s*openStudyDrawer/);

  assert.match(css, /\.teacher-chat-sidebar[\s\S]*bottom:\s*max\(12px/);
  assert.match(css, /\.teacher-chat-sidebar[\s\S]*z-index:\s*10/);
  assert.match(visitsJs, /Award \(\$\{prevDay\.slice\(5\)\}\)/);
  assert.match(studyJs, /Green Gift Box/);
  assert.doesNotMatch(studyJs, /🎁/);
});
