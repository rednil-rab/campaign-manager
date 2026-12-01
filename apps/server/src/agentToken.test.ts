import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from './app';
import { createMemoryCampaignRepo } from './campaigns/memoryCampaignRepo';
import { createMemoryShareRepo } from './shares/memoryShareRepo';
import { createMemoryUserRepo } from './users/memoryUserRepo';

const config = { jwtSecret: 'x'.repeat(32), bcryptRounds: 4, secureCookies: false };

let app: ReturnType<typeof createApp>;
beforeEach(() => {
  app = createApp({ users: createMemoryUserRepo(), campaigns: createMemoryCampaignRepo(), shares: createMemoryShareRepo(), config });
});

async function signUp(email: string) {
  const reg = await request(app).post('/api/auth/register').send({ email, password: 'correct horse' });
  return String(reg.headers['set-cookie']).split(';')[0];
}

async function setup() {
  const cookie = await signUp('dm@example.com');
  const campaign = (await request(app).post('/api/campaigns').set('Cookie', cookie).send({ sample: true })).body;
  const mint = (body: object = {}, c = cookie, id = campaign.id) =>
    request(app).post(`/api/campaigns/${id}/agent-token`).set('Cookie', c).send(body);
  const as = (token: string) => ({
    get: (url: string) => request(app).get(`/api/agent/v1${url}`).set('Authorization', `Bearer ${token}`),
    patch: (url: string, body: object) => request(app).patch(`/api/agent/v1${url}`).set('Authorization', `Bearer ${token}`).send(body),
  });
  return { cookie, campaign, mint, as };
}

describe('agent token endpoint', () => {
  it('needs a signed-in DM', async () => {
    const { campaign } = await setup();
    expect((await request(app).post(`/api/campaigns/${campaign.id}/agent-token`).send({})).status).toBe(401);
  });

  it('is only for the owner of the campaign', async () => {
    const { campaign, mint, cookie } = await setup();
    const other = await signUp('other@example.com');
    expect((await mint({}, other)).status).toBe(404);
    expect((await mint({}, cookie, 'nope')).status).toBe(404);
    expect((await mint({}, cookie, campaign.id)).status).toBe(200);
  });

  it('mints a token that reads the campaign and patches a character through /agent/v1', async () => {
    const { campaign, mint, as } = await setup();
    const res = await mint();
    expect(res.status).toBe(200);
    expect(res.body.expiresInSeconds).toBe(300);
    expect(res.headers['cache-control']).toBe('no-store');
    const dm = as(res.body.token);
    expect((await dm.get('/context/dm')).body.campaign.id).toBe(campaign.id);
    const patched = await dm.patch(`/characters/${campaign.characters[0].id}`, { id: 'p1', conditions: ['prone'] });
    expect(patched.status).toBe(200);
    expect(patched.body.conditions).toEqual(['prone']);
  });

  it('always mints a dm_turn token, whatever the body asks for', async () => {
    const { campaign, mint, as } = await setup();
    const res = await mint({ mode: 'player_action', characterId: campaign.characters[0].id });
    const dm = as(res.body.token);
    expect((await dm.get('/context/dm')).status).toBe(200);
    expect((await dm.get('/context/player')).status).toBe(400);
  });

  it('uses the given turnId, rejects a bad one and generates one when absent', async () => {
    const { campaign, mint, as, cookie } = await setup();
    const ok = await mint({ turnId: 'turn-xyz' });
    await as(ok.body.token).patch(`/characters/${campaign.characters[0].id}`, { id: 'p1', conditions: ['prone'] });
    const events = (await request(app).get('/api/campaigns').set('Cookie', cookie)).body[0].events as { id: string }[];
    expect(events.map((e) => e.id)).toContain(`audit:turn-xyz:char:${campaign.characters[0].id}:p1`);
    expect((await mint({ turnId: '' })).status).toBe(400);
    expect((await mint({ turnId: 'x'.repeat(101) })).status).toBe(400);
    expect((await mint({ turnId: 5 })).status).toBe(400);
    expect((await mint({})).status).toBe(200);
  });

  it('is not accepted as a session cookie', async () => {
    const { mint } = await setup();
    const { token } = (await mint()).body;
    expect((await request(app).get('/api/campaigns').set('Cookie', `qk_session=${token}`)).status).toBe(401);
  });

  it('limits how often a token can be minted', async () => {
    const { mint } = await setup();
    for (let i = 0; i < 60; i++) expect((await mint()).status).toBe(200);
    expect((await mint()).status).toBe(429);
  });

  it('limits each DM separately, so one busy DM does not block the others behind the same address', async () => {
    const { mint } = await setup();
    for (let i = 0; i < 61; i++) await mint();
    expect((await mint()).status).toBe(429);
    const otherCookie = await signUp('other@example.com');
    const otherCampaign = (await request(app).post('/api/campaigns').set('Cookie', otherCookie).send({ sample: true })).body;
    expect((await mint({}, otherCookie, otherCampaign.id)).status).toBe(200);
  });

  it('does not store the token in the campaign', async () => {
    const { mint, cookie } = await setup();
    const { token } = (await mint()).body;
    const stored = JSON.stringify((await request(app).get('/api/campaigns').set('Cookie', cookie)).body);
    expect(stored).not.toContain(token);
  });
});
