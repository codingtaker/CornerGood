import { Logger } from '@nestjs/common';
import sharp from 'sharp';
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
    {
      name: 'A',
      city: '',
      address: '',
      phones: [],
      position: null,
      photo: null,
    },
  ],
});
const week = roster('2026-12-21', '2026-12-27');
const answer = {
  status: 'ok',
  from: week.from,
  to: week.to,
  pharmacies: [
    {
      name: 'A',
      city: '',
      address: '',
      phones: [],
      position: null,
      photoUrl: null,
    },
  ],
};

describe('OnDutyPharmaciesService', () => {
  const onDuty = jest.fn<Promise<OnDutyRoster>, []>();
  const photo = jest.fn<Promise<Buffer>, [string]>();
  let service: OnDutyPharmaciesService;

  beforeEach(() => {
    jest.useFakeTimers({ now: new Date('2026-12-22T10:00:00Z') });
    jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    onDuty.mockReset();
    photo.mockReset();
    service = new OnDutyPharmaciesService({ onDuty, photo });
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
    expect(answers).toEqual([answer, answer]);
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

  it('names a photo once it is held, small and ours, and skips a broken one', async () => {
    jest.useRealTimers();
    const day = new Date().toISOString().slice(0, 10);
    const [a] = week.pharmacies;
    onDuty.mockResolvedValue({
      from: day,
      to: day,
      pharmacies: [
        { ...a, photo: 'https://source.test/good.jpg' },
        { ...a, photo: 'https://source.test/refused.jpg' },
        { ...a, photo: 'https://source.test/not-an-image.jpg' },
        a,
      ],
    });
    const jpeg = await sharp({
      create: { width: 1200, height: 900, channels: 3, background: 'green' },
    })
      .jpeg()
      .toBuffer();
    photo.mockImplementation((url) =>
      url.includes('good')
        ? Promise.resolve(jpeg)
        : url.includes('refused')
          ? Promise.reject(new Error('HTTP 403'))
          : Promise.resolve(Buffer.from('<?xml version="1.0"?>')),
    );
    const urls = async () => {
      const now = await service.current();
      return now.status === 'ok' ? now.pharmacies.map((p) => p.photoUrl) : [];
    };
    // The list does not wait for the pictures.
    expect(await urls()).toEqual([null, null, null, null]);
    const deadline = Date.now() + 5000;
    while (!(await urls())[0] && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
    const [good, ...others] = await urls();
    expect(good).toMatch(/^\/api\/v1\/pharmacies\/photos\/[0-9a-f]{24}$/);
    expect(others).toEqual([null, null, null]);
    expect(JSON.stringify(await service.current())).not.toContain('source');
    const stored = service.photo(good!.split('/').pop()!);
    expect(await sharp(stored!).metadata()).toMatchObject({
      format: 'webp',
      width: 640,
      height: 480,
    });
    expect(service.photo('unknown')).toBeNull();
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
