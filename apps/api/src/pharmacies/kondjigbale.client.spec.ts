import {
  KondjigbaleClient,
  readDay,
  readPhone,
  readPhoto,
  readRoster,
} from './kondjigbale.client';

const settings = {
  url: 'https://kondjigbale.test/',
  apiKey: 'key-1',
  accessToken: 'token-2',
  channel: 'channel-3',
  userKey: 'user-4',
  clientPhone: '+22890000000',
};

// Rows from the example of their documentation.
const denis = {
  nom: 'PHARMACIE DENIS',
  photo: 'https://eu2.contabostorage.com/x.jpg',
  ville: 'AGOE',
  prefecture: 'Agoè-Nyivé',
  contact_1: '93 08 46 40',
  contact_2: '70 12 35 85',
  email: '',
  adresse: 'Agoè Kové,  Carrefour KPOGLI ',
  latitude: '6.2477146',
  longitude: '1.1529594',
};
const answer = (pharmacies: unknown[] = [denis], more = {}) => ({
  status: '000',
  message: 'Operation completed successfully.',
  date_debut: '30/12/2024',
  date_fin: '05/01/2025',
  pharmacies,
  ...more,
});

describe('readRoster', () => {
  it('reads the period and a pharmacy', () => {
    expect(readRoster(answer())).toEqual({
      from: '2024-12-30',
      to: '2025-01-05',
      pharmacies: [
        {
          name: 'PHARMACIE DENIS',
          city: 'AGOE',
          address: 'Agoè Kové, Carrefour KPOGLI',
          phones: ['+22893084640', '+22870123585'],
          position: { lat: 6.2477146, lng: 1.1529594 },
          photo: 'https://eu2.contabostorage.com/x.jpg',
        },
      ],
    });
  });

  it.each([
    ['0.0', '0.0'],
    ['6.0050684', '1.195313'], // in the sea
    ['6.2721983', '1.4949207'], // past the eastern communes
    ['', ''],
  ])('drops the point %s, %s but keeps the pharmacy', (latitude, longitude) => {
    const { pharmacies } = readRoster(
      answer([{ ...denis, latitude, longitude }]),
    );
    expect(pharmacies).toHaveLength(1);
    expect(pharmacies[0].position).toBeNull();
  });

  it('leaves out other prefectures and rows without a name', () => {
    const { pharmacies } = readRoster(
      answer([
        denis,
        { ...denis, nom: 'PHARMACIE DE KARA', prefecture: 'Kozah' },
        { ...denis, nom: ' ' },
        null,
      ]),
    );
    expect(pharmacies.map((p) => p.name)).toEqual(['PHARMACIE DENIS']);
  });

  it('throws on their errors, without their message', () => {
    expect(() =>
      readRoster({ status: '004', message: 'bad channel-3' }),
    ).toThrow(/^Kondjigbale refused the request: status 004$/);
    expect(() => readRoster(null)).toThrow('status unknown');
  });

  it('throws without a period or without any pharmacy', () => {
    expect(() => readRoster(answer([denis], { date_fin: '' }))).toThrow(
      'no readable period',
    );
    expect(() => readRoster(answer([]))).toThrow('no pharmacy');
  });
});

it('reads days and phone numbers strictly', () => {
  expect(readDay('31/02/2026')).toBeNull();
  expect(readDay('2026-12-21')).toBeNull();
  expect(readPhone('+228 22 25 12 60')).toBe('+22822251260');
  expect(readPhone('')).toBeNull();
  expect(readPhone('123')).toBeNull();
});

it('keeps the address of real photos only, on public hosts', () => {
  const real = 'https://files.kondjigbale.test/pharmacies/pharma1.jpg';
  expect(readPhoto(real)).toBe(real);
  for (const refused of [
    '',
    'pharma1.jpg',
    'https://files.kondjigbale.test/pharmacies/default_pharma.jpg',
    'http://files.kondjigbale.test/a.jpg',
    'https://127.0.0.1/a.jpg',
    'https://[::1]/a.jpg',
    'https://localhost/a.jpg',
    'https://db.internal/a.jpg',
    'https://files.kondjigbale.test:8443/a.jpg',
  ]) {
    expect(readPhoto(refused)).toBeNull();
  }
});

describe('KondjigbaleClient', () => {
  it('reads a photo without any key, and gives up on a huge one', async () => {
    const fetchImpl = jest.fn<
      Promise<Response>,
      [URL | RequestInfo, RequestInit?]
    >(() => Promise.resolve(new Response('image')));
    const client = new KondjigbaleClient(settings, fetchImpl);
    expect((await client.photo('https://a.test/1.jpg')).toString()).toBe(
      'image',
    );
    expect(fetchImpl.mock.calls[0][1]).toMatchObject({ redirect: 'error' });
    expect(fetchImpl.mock.calls[0][1]?.headers).toBeUndefined();
    fetchImpl.mockResolvedValueOnce(
      new Response(new Uint8Array(5 * 1024 * 1024 + 1)),
    );
    await expect(client.photo('https://a.test/2.jpg')).rejects.toThrow(
      'too large',
    );
    fetchImpl.mockResolvedValueOnce(new Response('no', { status: 403 }));
    await expect(client.photo('https://a.test/3.jpg')).rejects.toThrow('403');
  });

  it('sends the keys, and CornerGood as the only client', async () => {
    const fetchImpl = jest.fn<
      Promise<Response>,
      [URL | RequestInfo, RequestInit?]
    >(() => Promise.resolve(Response.json(answer())));
    await new KondjigbaleClient(settings, fetchImpl).onDuty();
    const [url, init] = fetchImpl.mock.calls[0];
    expect((url as URL).href).toBe('https://kondjigbale.test/pharmacies/garde');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { apiKey: 'key-1' },
      redirect: 'error',
    });
    // No latitude, no longitude: nothing about a visitor.
    expect(Object.fromEntries(init!.body as FormData)).toEqual({
      access_token: 'token-2',
      c_identifiant: 'channel-3',
      u_identifiant: 'user-4',
      client: '{"fullname":"CornerGood","phone":"+22890000000"}',
    });
  });

  it('reports a failure without any key', async () => {
    const run = (reply: () => Promise<Response>) =>
      new KondjigbaleClient(settings, reply).onDuty();
    await expect(
      run(() => Promise.reject(new TypeError('key-1 token-2'))),
    ).rejects.toThrow(/^Kondjigbale could not be reached: TypeError$/);
    await expect(
      run(() => Promise.resolve(new Response('<html>', { status: 502 }))),
    ).rejects.toThrow('Kondjigbale answered HTTP 502');
  });
});
