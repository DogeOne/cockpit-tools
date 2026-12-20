import assert from 'node:assert/strict';
import test from 'node:test';
import { loadHookModule } from '../../tests/helpers/reactHookHarness';
import type { CodexWakeupTask } from '../types/codexWakeup';

test('codexWakeupService maps accountStaggerMinutes, staggerProgress, and cancelStaggerRound', async () => {
  const calls: Array<{ command: string; payload: unknown }> = [];
  const rawTaskResponse = {
    id: 'task-1',
    name: 'Staggered',
    enabled: true,
    accountIds: ['acc-b', 'acc-a', 'acc-c'],
    useApiServicePool: false,
    schedule: {
      kind: 'quota_reset',
      weeklyDays: [],
      quotaResetWindow: 'primary_window',
      quotaResetDelayMinutes: 0,
      accountStaggerMinutes: 60,
    },
    createdAt: 1000,
    updatedAt: 2000,
    nextRunAt: 5600,
    staggerProgress: {
      roundId: 'round-1',
      anchorAccountId: 'acc-b',
      anchorResetAt: 2000,
      totalCount: 3,
      completedCount: 1,
      successCount: 1,
      failureCount: 0,
      skippedCount: 0,
      nextAccountId: 'acc-a',
      nextDueAt: 5600,
    },
  };

  const h = loadHookModule(new URL('./codexWakeupService.ts', import.meta.url), {
    '@tauri-apps/api/core': {
      invoke: async (command: string, payload?: unknown) => {
        calls.push({ command, payload });
        if (command === 'codex_wakeup_cancel_stagger_round') {
          return {
            enabled: true,
            tasks: [{ ...rawTaskResponse, staggerProgress: undefined }],
            modelPresets: [],
            modelPresetMigrations: [],
          };
        }
        return {
          enabled: true,
          tasks: [rawTaskResponse],
          modelPresets: [],
          modelPresetMigrations: [],
        };
      },
    },
  });

  const loaded = await h.exports.getCodexWakeupState();
  assert.equal(loaded.tasks[0].schedule.account_stagger_minutes, 60);
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.tasks[0].account_ids)), ['acc-b', 'acc-a', 'acc-c']);
  assert.deepEqual(JSON.parse(JSON.stringify(loaded.tasks[0].stagger_progress)), {
    round_id: 'round-1',
    anchor_account_id: 'acc-b',
    anchor_reset_at: 2000,
    total_count: 3,
    completed_count: 1,
    success_count: 1,
    failure_count: 0,
    skipped_count: 0,
    next_account_id: 'acc-a',
    next_due_at: 5600,
  });

  const taskInput: CodexWakeupTask = loaded.tasks[0];
  await h.exports.saveCodexWakeupState(true, [taskInput], [], []);
  const saveCall = calls.find((c) => c.command === 'codex_wakeup_save_state');
  assert.ok(saveCall);
  const savedTask = (saveCall.payload as { tasks: Array<Record<string, unknown>> }).tasks[0];
  assert.deepEqual(JSON.parse(JSON.stringify(savedTask.accountIds)), ['acc-b', 'acc-a', 'acc-c']);
  assert.equal((savedTask.schedule as Record<string, unknown>).accountStaggerMinutes, 60);
  assert.equal('staggerProgress' in savedTask, false);

  const cancelled = await h.exports.cancelCodexWakeupStaggerRound('task-1');
  assert.equal(cancelled.tasks[0].stagger_progress, undefined);
  assert.deepEqual(
    JSON.parse(JSON.stringify(calls.find((c) => c.command === 'codex_wakeup_cancel_stagger_round')?.payload)),
    { taskId: 'task-1' },
  );

  h.unmount();
});
