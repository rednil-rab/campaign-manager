import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { requireAuth } from '../auth/session';
import type { CampaignRepo } from '../campaigns/types';
import type { Config } from '../config';
import { HttpError } from '../errors';
import { rateLimit } from '../rateLimit';
import { AGENT_TOKEN_TTL_SECONDS, mintAgentToken } from './token';

/**
 * Lets a signed-in DM hand a short-lived agent token to the DM assistant.
 * The mode is fixed to `dm_turn`: the caller cannot ask for a player or recap token.
 */
export function agentTokenRouter(campaigns: CampaignRepo, config: Pick<Config, 'jwtSecret'>) {
  const router = Router();

  router.post(
    '/:campaignId/agent-token',
    requireAuth(config.jwtSecret),
    rateLimit({ windowMs: 60_000, max: 60, key: (req) => req.userId }),
    async (req, res) => {
      const campaignId = String(req.params.campaignId);
      const requested = (req.body as Record<string, unknown> | undefined)?.turnId;
      if (requested !== undefined && (typeof requested !== 'string' || !requested.trim() || requested.length > 100)) {
        throw new HttpError(400, 'turnId must be a string of 1 to 100 characters');
      }
      if (!(await campaigns.get(req.userId!, campaignId))) throw new HttpError(404, 'Campaign not found');
      const token = mintAgentToken(config.jwtSecret, {
        ownerId: req.userId!,
        campaignId,
        turnId: requested ?? randomUUID(),
        mode: 'dm_turn',
      });
      res.setHeader('Cache-Control', 'no-store');
      res.json({ token, expiresInSeconds: AGENT_TOKEN_TTL_SECONDS });
    },
  );

  return router;
}
