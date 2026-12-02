import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { listenOwnOverdueActions } from '@/services/crmActivity.service';

const { apiGet } = vi.hoisted(() => ({ apiGet: vi.fn() }));

vi.mock('@/services/api.service', () => ({
  ApiRequestError: class extends Error {},
  apiGet,
  apiSend: vi.fn(),
}));

const FIVE_MINUTES = 5 * 60_000;

describe('reminders poll', () => {
  let win: EventTarget;
  let doc: EventTarget & { visibilityState: string };

  beforeEach(() => {
    vi.useFakeTimers();
    apiGet.mockReset();
    apiGet.mockResolvedValue({ actions: [] });
    win = new EventTarget();
    doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', doc);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('re-reads overdue actions on focus and on the timer, and stops on unsubscribe', async () => {
    const onChange = vi.fn();
    const onError = vi.fn();
    const stop = listenOwnOverdueActions('st_10', '2026-12-02', onChange, onError);
    await vi.advanceTimersByTimeAsync(0);

    expect(apiGet).toHaveBeenCalledTimes(1);
    expect(apiGet).toHaveBeenCalledWith('/crm/activity/mine/overdue', { today: '2026-12-02' });
    expect(onChange).toHaveBeenCalledWith([]);

    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(apiGet).toHaveBeenCalledTimes(2);

    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(0);
    expect(apiGet).toHaveBeenCalledTimes(3);

    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(apiGet).toHaveBeenCalledTimes(4);

    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(0);
    expect(apiGet).toHaveBeenCalledTimes(4);

    apiGet.mockRejectedValueOnce(new Error('offline'));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES);
    expect(onError).toHaveBeenCalledWith(expect.any(Error));

    stop();
    win.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(FIVE_MINUTES * 3);
    expect(apiGet).toHaveBeenCalledTimes(5);
  });

  it('drops a reply that lands after unsubscribe', async () => {
    let resolve: (value: unknown) => void = () => {};
    apiGet.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    const onChange = vi.fn();
    const stop = listenOwnOverdueActions('st_10', '2026-12-02', onChange, vi.fn());
    stop();
    resolve({ actions: [] });
    await vi.advanceTimersByTimeAsync(0);
    expect(onChange).not.toHaveBeenCalled();
  });
});
