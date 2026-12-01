const json = (schema: object) => ({ content: { 'application/json': { schema } } });
const obj = { type: 'object' } as const;
const str = { type: 'string' } as const;
const idParam = (name: string) => ({ name, in: 'path', required: true, schema: str });
const ok = (description = 'OK') => ({ description });
const cookie = [{ cookieAuth: [] }];
const agent = [{ agentToken: [] }];

const entityPaths = (kind: string, label: string) => ({
  [`/campaigns/{id}/${kind}/{entityId}`]: {
    put: {
      tags: ['Campaign data'],
      summary: `Create or replace a ${label}`,
      description: 'The id in the body must match the URL. Returns the updated campaign.',
      security: cookie,
      parameters: [idParam('id'), idParam('entityId')],
      requestBody: { required: true, ...json(obj) },
      responses: { 200: ok('Updated campaign'), 400: ok('Invalid input'), 404: ok('Campaign not found') },
    },
    delete: {
      tags: ['Campaign data'],
      summary: `Delete a ${label}`,
      security: cookie,
      parameters: [idParam('id'), idParam('entityId')],
      responses: { 200: ok('Updated campaign'), 404: ok('Campaign not found') },
    },
  },
});

const changeExamples = {
  add_item: { value: { id: 'c1', action: 'add_item', itemId: 'i-rope', name: 'Rope', quantity: 1 } },
  remove_item: { value: { id: 'c2', action: 'remove_item', itemId: 'i-rope' } },
  set_item_quantity: { value: { id: 'c3', action: 'set_item_quantity', itemId: 'i-rope', quantity: 2 } },
  set_quest_status: { value: { id: 'c4', action: 'set_quest_status', questId: '<quest id>', status: 'active' } },
  set_npc_disposition: { value: { id: 'c5', action: 'set_npc_disposition', npcId: '<npc id>', disposition: 'friendly' } },
  reveal: { value: { id: 'c6', action: 'reveal', type: 'npc', targetId: '<npc id>' } },
  add_session_note: { value: { id: 'c7', action: 'add_session_note', sessionId: '<session id>', text: 'The party found a hidden door.' } },
};

export const openApiSpec = {
  openapi: '3.0.3',
  info: {
    title: 'Questkeeper API',
    version: '0.1.0',
    description:
      'Development docs. Sign in with **Auth → login** first: the session cookie is then sent automatically (use this page from the same origin as the API). ' +
      'For the agent endpoints, call **Dev → mint agent token** (local development only), then press Authorize and paste the token. ' +
      'In production the server mints agent tokens itself.',
  },
  servers: [{ url: '/api' }],
  tags: [{ name: 'Auth' }, { name: 'Campaigns' }, { name: 'Campaign data' }, { name: 'Approvals' }, { name: 'Share links' }, { name: 'Player' }, { name: 'Agent' }, { name: 'Dev' }],
  components: {
    securitySchemes: {
      cookieAuth: { type: 'apiKey', in: 'cookie', name: 'qk_session' },
      agentToken: { type: 'http', scheme: 'bearer', description: 'Short-lived token (5 minutes) for one campaign and one turn.' },
    },
  },
  paths: {
    '/health': { get: { summary: 'Health check', responses: { 200: ok() } } },
    '/auth/register': {
      post: {
        tags: ['Auth'],
        summary: 'Create an account (also signs in)',
        requestBody: { required: true, ...json({ ...obj, properties: { email: str, password: str } }) },
        responses: { 201: ok('Created'), 400: ok('Invalid input'), 409: ok('Email taken') },
      },
    },
    '/auth/login': {
      post: {
        tags: ['Auth'],
        summary: 'Sign in (sets the session cookie)',
        requestBody: { required: true, ...json({ ...obj, properties: { email: str, password: str } }) },
        responses: { 200: ok('Signed in'), 401: ok('Invalid email or password') },
      },
    },
    '/auth/logout': { post: { tags: ['Auth'], summary: 'Sign out', responses: { 204: ok() } } },
    '/auth/me': { get: { tags: ['Auth'], summary: 'Current user', security: cookie, responses: { 200: ok(), 401: ok() } } },

    '/campaigns': {
      get: { tags: ['Campaigns'], summary: 'List your campaigns', security: cookie, responses: { 200: ok() } },
      post: {
        tags: ['Campaigns'],
        summary: 'Create a campaign',
        security: cookie,
        requestBody: { required: true, ...json({ ...obj, properties: { name: str, sample: { type: 'boolean' } } }) },
        responses: { 201: ok('Created') },
      },
    },
    '/campaigns/{id}': {
      patch: {
        tags: ['Campaigns'],
        summary: 'Rename a campaign',
        security: cookie,
        parameters: [idParam('id')],
        requestBody: { required: true, ...json({ ...obj, properties: { name: str } }) },
        responses: { 200: ok() },
      },
      delete: { tags: ['Campaigns'], summary: 'Delete a campaign', security: cookie, parameters: [idParam('id')], responses: { 204: ok(), 404: ok() } },
    },
    ...entityPaths('characters', 'character'),
    ...entityPaths('npcs', 'NPC'),
    ...entityPaths('quests', 'quest'),
    ...entityPaths('sessions', 'session'),
    ...entityPaths('stats', 'stat'),
    ...entityPaths('races', 'race'),
    ...entityPaths('classes', 'class'),

    '/campaigns/{id}/pending': {
      get: { tags: ['Approvals'], summary: 'Changes the agent proposed that wait for approval', security: cookie, parameters: [idParam('id')], responses: { 200: ok() } },
    },
    '/campaigns/{id}/pending/{changeId}/approve': {
      post: { tags: ['Approvals'], summary: 'Approve and apply a pending change', security: cookie, parameters: [idParam('id'), idParam('changeId')], responses: { 200: ok('Updated campaign'), 400: ok(), 404: ok() } },
    },
    '/campaigns/{id}/pending/{changeId}/reject': {
      post: { tags: ['Approvals'], summary: 'Discard a pending change', security: cookie, parameters: [idParam('id'), idParam('changeId')], responses: { 200: ok('Updated campaign'), 404: ok() } },
    },
    '/campaigns/{id}/shares': {
      get: { tags: ['Share links'], summary: 'List share tokens for a campaign', security: cookie, parameters: [idParam('id')], responses: { 200: ok() } },
    },
    '/campaigns/{id}/characters/{characterId}/share': {
      post: { tags: ['Share links'], summary: 'Create (or replace) a character share link', security: cookie, parameters: [idParam('id'), idParam('characterId')], responses: { 201: ok('{ characterId, token }') } },
      delete: { tags: ['Share links'], summary: 'Revoke a character share link', security: cookie, parameters: [idParam('id'), idParam('characterId')], responses: { 204: ok() } },
    },

    '/campaigns/{id}/characters/{characterId}/portrait': {
      get: { tags: ['Portraits'], summary: 'The character’s portrait image', security: cookie, parameters: [idParam('id'), idParam('characterId')], responses: { 200: ok('image/jpeg, image/png or image/webp'), 404: ok() } },
      put: {
        tags: ['Portraits'],
        summary: 'Upload or replace the portrait (raw JPEG, PNG or WebP body, up to 500 KB); returns the updated campaign',
        security: cookie,
        parameters: [idParam('id'), idParam('characterId')],
        requestBody: { required: true, content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } }, 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/webp': { schema: { type: 'string', format: 'binary' } } } },
        responses: { 200: ok(), 400: ok('not a JPEG, PNG or WebP image, or the portrait quota (25 per campaign, 100 per account) is reached'), 404: ok(), 413: ok('over 500 KB') },
      },
      delete: { tags: ['Portraits'], summary: 'Remove the portrait; returns the updated campaign', security: cookie, parameters: [idParam('id'), idParam('characterId')], responses: { 200: ok(), 404: ok() } },
    },
    '/campaigns/{id}/characters/{characterId}/portrait/generate': {
      post: {
        tags: ['Portraits'],
        summary: 'Generate a portrait preview from a prompt; nothing is saved (upload it to keep it). Counts against a daily limit per account',
        security: cookie,
        parameters: [idParam('id'), idParam('characterId')],
        requestBody: { required: true, ...json({ ...obj, properties: { prompt: str } }) },
        responses: { 200: ok('{ contentType, data } with base64 image data'), 400: ok(), 404: ok(), 422: ok('the provider refused the prompt'), 429: ok('daily limit reached, per account or across all accounts'), 502: ok('the provider failed'), 503: ok('generation is not configured') },
      },
    },

    '/campaigns/{id}/npcs/{npcId}/portrait': {
      get: { tags: ['Portraits'], summary: 'The NPC’s portrait image (DM only)', security: cookie, parameters: [idParam('id'), idParam('npcId')], responses: { 200: ok('image/jpeg, image/png or image/webp'), 404: ok() } },
      put: {
        tags: ['Portraits'],
        summary: 'Upload or replace the NPC’s portrait (raw JPEG, PNG or WebP body, up to 500 KB); returns the updated campaign',
        security: cookie,
        parameters: [idParam('id'), idParam('npcId')],
        requestBody: { required: true, content: { 'image/jpeg': { schema: { type: 'string', format: 'binary' } }, 'image/png': { schema: { type: 'string', format: 'binary' } }, 'image/webp': { schema: { type: 'string', format: 'binary' } } } },
        responses: { 200: ok(), 400: ok('not a JPEG, PNG or WebP image, or the shared portrait quota is reached'), 404: ok(), 413: ok('over 500 KB') },
      },
      delete: { tags: ['Portraits'], summary: 'Remove the NPC’s portrait; returns the updated campaign', security: cookie, parameters: [idParam('id'), idParam('npcId')], responses: { 200: ok(), 404: ok() } },
    },
    '/campaigns/{id}/npcs/{npcId}/portrait/generate': {
      post: {
        tags: ['Portraits'],
        summary: 'Generate an NPC portrait preview from a prompt; nothing is saved (upload it to keep it). Shares the daily limits with character portraits',
        security: cookie,
        parameters: [idParam('id'), idParam('npcId')],
        requestBody: { required: true, ...json({ ...obj, properties: { prompt: str } }) },
        responses: { 200: ok('{ contentType, data } with base64 image data'), 400: ok(), 404: ok(), 422: ok('the provider refused the prompt'), 429: ok('daily limit reached, per account or across all accounts'), 502: ok('the provider failed'), 503: ok('generation is not configured') },
      },
    },

    '/play/{token}/npcs/{npcId}/portrait': {
      get: {
        tags: ['Player'],
        summary: 'The portrait of an NPC the DM has revealed (no sign-in; the token is the credential). Hidden NPCs, unknown NPCs and NPCs without a portrait all answer an identical 404',
        parameters: [idParam('token'), idParam('npcId')],
        responses: { 200: ok('image/jpeg, image/png or image/webp'), 404: ok() },
      },
    },

    '/play/{token}/portrait': {
      get: { tags: ['Player'], summary: 'The shared character’s portrait (no sign-in; the token is the credential)', parameters: [idParam('token')], responses: { 200: ok('image/jpeg, image/png or image/webp'), 404: ok() } },
    },

    '/play/{token}': {
      get: { tags: ['Player'], summary: 'A player’s own sheet plus the quests and NPCs the DM has revealed (no sign-in; the token is the credential)', parameters: [idParam('token')], responses: { 200: ok(), 404: ok() } },
      put: {
        tags: ['Player'],
        summary: 'Update the player’s inventory and notes; returns the same view as GET',
        parameters: [idParam('token')],
        requestBody: { required: true, ...json({ ...obj, properties: { inventory: { type: 'array', items: obj }, playerNotes: str } }) },
        responses: { 200: ok(), 400: ok(), 404: ok() },
      },
    },
    '/play/{token}/events': {
      get: {
        tags: ['Player'],
        summary: 'Subscribe to player-view updates and share-link revocation events using Server-Sent Events',
        parameters: [idParam('token')],
        responses: { 200: { description: 'text/event-stream; update events require fetching GET /play/{token}' }, 404: ok() },
      },
    },

    '/agent/v1/context/player': { get: { tags: ['Agent'], summary: 'What the acting player’s character can see', security: agent, responses: { 200: ok(), 401: ok() } } },
    '/agent/v1/context/dm': { get: { tags: ['Agent'], summary: 'Full campaign (recap and dm_turn tokens only)', security: agent, responses: { 200: ok(), 403: ok('player_action token') } } },
    '/agent/v1/events': {
      post: {
        tags: ['Agent'],
        summary: 'Append a log event (repeating an id does nothing)',
        security: agent,
        requestBody: {
          required: true,
          ...json({
            ...obj,
            required: ['id', 'kind', 'text', 'visibility'],
            properties: {
              id: str,
              kind: { type: 'string', enum: ['narration', 'roll', 'note', 'reveal', 'change'] },
              text: str,
              visibility: { type: 'string', enum: ['table', 'dm'] },
              sessionId: str,
            },
          }),
          content: { 'application/json': { schema: obj, example: { id: 'e1', kind: 'narration', text: 'The gate creaks open.', visibility: 'table' } } },
        },
        responses: { 201: ok(), 400: ok() },
      },
    },
    '/agent/v1/roll': {
      post: {
        tags: ['Agent'],
        summary: 'Roll dice on the server (repeating an id replays the result)',
        security: agent,
        requestBody: { required: true, content: { 'application/json': { schema: obj, example: { id: 'r1', dice: '2d6+1', reason: 'Perception' } } } },
        responses: { 200: ok(), 400: ok() },
      },
    },
    '/agent/v1/changes': {
      post: {
        tags: ['Agent'],
        summary: 'Propose a change: applied, pending_approval, or rejected',
        description: 'Deleting an item and completing or failing a quest wait for DM approval. Pick an example from the dropdown.',
        security: agent,
        requestBody: { required: true, content: { 'application/json': { schema: obj, examples: changeExamples } } },
        responses: { 200: ok('{ status: applied | pending_approval | rejected, reason? }'), 400: ok() },
      },
    },
    '/campaigns/{campaignId}/agent-token': {
      parameters: [{ name: 'campaignId', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Agent'],
        summary: 'Mint a 5-minute dm_turn agent token for one of your campaigns (used by the DM assistant)',
        description:
          'Needs your session cookie and a campaign you own. The mode is always `dm_turn` and cannot be chosen. `turnId` (1 to 100 characters) is optional; the server generates one when absent. Limited to 60 requests per minute per client address.',
        security: cookie,
        requestBody: { required: false, content: { 'application/json': { schema: obj, example: { turnId: 'action-123' } } } },
        responses: { 200: ok('{ token, expiresInSeconds }'), 400: ok('Bad turnId'), 401: ok(), 404: ok('Not your campaign'), 429: ok() },
      },
    },
    '/agent/v1/characters': {
      get: { tags: ['Agent'], summary: 'List characters (a player_action token sees only its own)', security: agent, responses: { 200: ok('[{ id, name, player, race, characterClass }]'), 401: ok() } },
    },
    '/agent/v1/characters/{id}': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: {
        tags: ['Agent'],
        summary: 'Get a character: full record for dm_turn and recap, the player view for player_action',
        security: agent,
        responses: { 200: ok(), 401: ok(), 403: ok('player_action token for another character'), 404: ok() },
      },
      patch: {
        tags: ['Agent'],
        summary: 'Update a character directly (dm_turn, or player_action for its own character)',
        description:
          'At least one of: stats ({ statId: integer }, merged; HP is a stat), conditions (replaces the list), inventory ({ upsert: items by id, remove: item ids }), playerNotes, notes (DM notes; dm_turn only). `id` is a request id: a retried request logs once. Each update adds a DM-only event to the game log.',
        security: agent,
        requestBody: {
          required: true,
          content: { 'application/json': { schema: obj, example: { id: 'u1', stats: { hp: 12 }, conditions: ['poisoned'], inventory: { upsert: [{ id: 'i-lamp', name: 'Lamp', quantity: 1, notes: '' }] } } } },
        },
        responses: { 200: ok('The updated character'), 400: ok(), 401: ok(), 403: ok('recap token, another character, or notes from a player turn'), 404: ok(), 409: ok('Saved by another request; retry') },
      },
    },
    '/agent/v1/sessions': {
      get: { tags: ['Agent'], summary: 'List sessions (a player_action token sees only attended sessions, without summaries)', security: agent, responses: { 200: ok(), 401: ok() } },
      post: {
        tags: ['Agent'],
        summary: 'Create a session (dm_turn only); the number is assigned by the server',
        description: 'The client-chosen `id` makes a retry harmless: an existing id returns 200 and changes nothing. `playedOn` defaults to today (UTC).',
        security: agent,
        requestBody: { required: true, content: { 'application/json': { schema: obj, example: { id: 's-4', title: 'Into the marsh', playedOn: '2026-11-26' } } } },
        responses: { 200: ok('Already existed'), 201: ok('Created'), 400: ok(), 401: ok(), 403: ok('Not a dm_turn token'), 409: ok() },
      },
    },
    '/agent/v1/sessions/{id}': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      get: { tags: ['Agent'], summary: 'Get a session (404 for a session a player token did not attend)', security: agent, responses: { 200: ok(), 401: ok(), 404: ok() } },
      patch: {
        tags: ['Agent'],
        summary: 'Update a session (dm_turn only)',
        description: 'At least one of: title, summary (replaces), note (appended to the summary; safe to retry). `id` is a request id.',
        security: agent,
        requestBody: { required: true, content: { 'application/json': { schema: obj, example: { id: 'u1', note: 'The bridge fell.' } } } },
        responses: { 200: ok('The updated session'), 400: ok(), 401: ok(), 403: ok(), 404: ok(), 409: ok() },
      },
    },
    '/agent/v1/sessions/{id}/end': {
      parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
      post: {
        tags: ['Agent'],
        summary: 'End a session (dm_turn only): sets endedAt; editing stays possible and a repeat keeps the first time',
        security: agent,
        responses: { 200: ok('The session'), 401: ok(), 403: ok(), 404: ok(), 409: ok() },
      },
    },

    '/dev/agent-token': {
      post: {
        tags: ['Dev'],
        summary: 'Mint an agent token for one of your campaigns (local development only; 404 in production)',
        security: cookie,
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: obj,
              example: { campaignId: '<campaign id>', mode: 'player_action', characterId: '<character id>' },
            },
          },
        },
        responses: { 200: ok('{ token, expiresInSeconds }'), 400: ok(), 404: ok() },
      },
    },
  },
};

const page = `<!doctype html>
<html><head><meta charset="utf-8"><title>Questkeeper API</title>
<link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css"></head>
<body><div id="ui"></div>
<script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
<script>SwaggerUIBundle({ url: '/api/docs/openapi.json', dom_id: '#ui', persistAuthorization: true });</script>
</body></html>`;

export const docsPage = () => page;
