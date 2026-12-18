import test from 'node:test';
import assert from 'node:assert/strict';
import { localDay, monthGrid, moveDay, StudyLog } from '../public/days.js';

test('Calendar uses local days including leap years and Monday-first month headings', () => {
  assert.equal(localDay(new Date(2026, 11, 31, 23, 59, 59)), '2026-12-31');
  assert.equal(moveDay('2026-12-31', 1), '2027-01-01');
  assert.equal(moveDay('2024-03-01', -1), '2024-02-29');
  assert.equal(moveDay('2026-03-08', 1), '2026-03-09');
  assert.equal(monthGrid('2024-02').filter(Boolean).length, 29);
  assert.equal(monthGrid('2026-02').indexOf('2026-02-01'), 6);
  assert.equal(monthGrid('2026-06')[0], '2026-06-01');
});

test('Distinct words are counted once per day across restarts and trigger the goal', () => {
  const now = () => new Date(2026, 11, 18, 8);
  const diary = new StudyLog(null, now);
  assert.deepEqual(diary.summary(), { today: '2026-12-18', goal: 10, words: 0, done: false, streak: 0 });
  assert.equal(diary.record('word'), false);
  assert.equal(diary.record('word', ' '), false);
  for (let i = 0; i < 9; i++) assert.ok(diary.record('word', i));
  assert.equal(diary.summary().done, false);
  assert.equal(diary.record('word', ' Tomato '), true);
  assert.equal(diary.record('word', 'tomato'), false);
  assert.deepEqual(diary.summary(), { today: '2026-12-18', goal: 10, words: 10, done: true, streak: 1 });
  const serialized = JSON.stringify(diary);
  assert.doesNotMatch(serialized, /tomato/i);
  const after = new StudyLog(JSON.parse(serialized), now);
  assert.equal(after.record('word', 'TOMATO'), false);
  assert.equal(after.check(), false);
  assert.deepEqual(after.summary(), diary.summary());
});

test('Manual check-in needs real activity, counts once, and accepts non-vocabulary work', () => {
  const diary = new StudyLog();
  assert.equal(diary.record('bogus', 2), false);
  assert.equal(diary.check(), false);
  for (const kind of ['conversation', 'listening', 'reading', 'writing', 'review', 'live']) {
    assert.ok(diary.record(kind, 'session-one'));
    assert.equal(diary.record(kind, 'session-one'), false);
  }
  assert.ok(diary.record('conversation'));
  assert.equal(diary.days[diary.today()].counts.conversation, 2);
  assert.equal(diary.summary().done, false);
  assert.ok(diary.check());
  assert.equal(diary.check(), false);
  assert.equal(diary.summary().words, 0);
  assert.doesNotMatch(JSON.stringify(diary), /session-one/);
});

test('Midnight resets the counter but yesterday stays in streak until a full missed day', () => {
  let date = new Date(2026, 11, 31, 23, 59);
  const diary = new StudyLog(null, () => date);
  diary.setGoal(1);
  diary.record('word', 'amazing');
  date = new Date(2027, 0, 1, 0, 0);
  assert.deepEqual(diary.summary(), { today: '2027-01-01', words: 0, goal: 1, done: false, streak: 1 });
  assert.equal(diary.check(), false);
  assert.ok(diary.record('word', 'amazing'));
  assert.equal(diary.summary().streak, 2);
  date = new Date(2027, 0, 3);
  assert.equal(diary.summary().streak, 0);
  diary.record('reading');
  diary.check();
  assert.equal(diary.summary().streak, 1);
  const saved = JSON.parse(JSON.stringify(diary));
  assert.ok(saved.days['2026-12-31'].done);
  assert.equal(saved.seen['2026-12-31'], undefined);
});

test('Goal changes only affect today, never unset a check-in or count a future date', () => {
  const diary = new StudyLog(
    {
      goal: -4,
      days: {
        '2026-12-19': { counts: { word: 99 }, done: true },
        '2026-02-31': { counts: { word: 1 }, done: true },
        '2026-12-17': { counts: { word: 2 }, done: false },
        '2026-12-18': { counts: { word: -10 }, done: true },
      },
    },
    () => new Date(2026, 11, 18),
  );
  assert.equal(diary.days['2026-02-31'], undefined);
  for (const invalid of [0, 8001, 1.5, '5', NaN]) assert.equal(diary.setGoal(invalid), false);
  assert.equal(diary.summary().goal, 10);
  assert.equal(diary.summary().done, false);
  diary.record('word', 'ten');
  assert.ok(diary.setGoal(1));
  assert.equal(diary.summary().streak, 1);
  assert.equal(diary.days['2026-12-17'].done, false);
  diary.setGoal(8000);
  assert.ok(diary.summary().done);
  const saved = new StudyLog(JSON.parse(JSON.stringify(diary)), () => new Date(2026, 11, 18));
  assert.equal(saved.summary().goal, 8000);
  assert.equal(saved.summary().words, 1);
});
