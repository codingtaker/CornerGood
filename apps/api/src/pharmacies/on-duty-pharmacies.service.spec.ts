import { Logger } from '@nestjs/common';
import type { OnDutyRoster } from './kondjigbale.client';
import {
  OnDutyPharmaciesService,
  REFRESH_MS,
  RETRY_MS,
} from './on-duty-pharmacies.service';

const roster = (from: string, to: string): OnDutyRoster => ({
  from,
  to,
  pharmacies: [
    { name: 'A', city: '', address: '', phones: [], position: null },
  ],
});
const week = roster('2026-12-21', '2026-12-27');

describe('OnDutyPharmaciesService', () => {
  const onDuty = jest.fn<Promise<OnDutyRoster>, []>();
  let service: OnDutyPharmaciesService;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    onDuty.mockReset();
    service = new OnDutyPharmaciesService({ onDuty });
  });
  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it('is off without keys', async () => {
    const off = new OnDutyPharmaciesService(null);
    expect(await off.current()).toEqual({ status: 'off' });
  });

  it('asks once for many visitors at the same time, then keeps it', async () => {
    onDuty.mockResolvedValue(week);
    const answers = await Promise.all([service.current(), service.current()]);
    expect(answers).toEqual([
      { status: 'ok', ...week },
      { status: 'ok', ...week },
    ]);
    jest.advanceTimersByTime(REFRESH_MS - 1);
    await service.current();
    expect(onDuty).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(1);
    await service.current();
    expect(onDuty).toHaveBeenCalledTimes(2);
  });

  it('keeps serving the week while Kondjigbale is down', async () => {
    onDuty.mockResolvedValueOnce(week).mockRejectedValue(new Error('down'));
    await service.current();
    jest.advanceTimersByTime(REFRESH_MS);
    expect((await service.current()).status).toBe('ok');
    await jest.advanceTimersByTimeAsync(0);
    expect((await service.current()).status).toBe('ok');
  });

  it('never gives the pharmacies of a week that has ended', async () => {
    onDuty.mockResolvedValue(week);
    jest.setSystemTime(new Date('2026-12-27T23:00:00Z'));
    expect((await service.current()).status).toBe('ok');
    // An hour later, long before the 6 hours: asked again, same old list.
    jest.setSystemTime(new Date('2026-12-28T00:00:00Z'));
    expect(await service.current()).toEqual({ status: 'unavailable' });
    expect(onDuty).toHaveBeenCalledTimes(2);
    // The new week, once published.
    onDuty.mockResolvedValue(roster('2026-12-28', '2027-01-03'));
    jest.advanceTimersByTime(RETRY_MS);
    expect((await service.current()).status).toBe('ok');
  });

  it('waits 5 minutes after a failure', async () => {
    onDuty.mockRejectedValue(new Error('down'));
    expect(await service.current()).toEqual({ status: 'unavailable' });
    await service.current();
    expect(onDuty).toHaveBeenCalledTimes(1);
    jest.advanceTimersByTime(RETRY_MS);
    await service.current();
    expect(onDuty).toHaveBeenCalledTimes(2);
  });
});
