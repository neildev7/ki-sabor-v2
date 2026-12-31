import { Router } from 'express';
import { pool as conexoes } from '../db/pool.js';
import { roles as papeis } from '../middleware/auth.js';

function roteadorTecnico() {
  const r = Router();
  r.get('/state', papeis('MANAGER'), async (requisicao, resposta, proximo) => {
    try {
      const [[db]] = await conexoes.query('SELECT VERSION() AS versao, CONNECTION_ID() AS conexaoId');
      const configuracao = {
        nodeEnv: process.env.NODE_ENV || 'development',
        porta: Number(process.env.PORT || 3000),
        publicDemo: process.env.KS_PUBLIC_DEMO === '1',
        sessaoConfigurada: Boolean(process.env.SESSION_SECRET),
        chaveDeDadosConfigurada: Boolean(process.env.DATA_ENCRYPTION_KEY),
        googleRoutesConfigurado: Boolean(process.env.GOOGLE_ROUTES_API_KEY),
        appOriginConfigurado: Boolean(process.env.APP_ORIGIN),
        whatsappConfigurado: Boolean(
          process.env.WHATSAPP_ACCESS_TOKEN &&
          process.env.WHATSAPP_VERIFY_TOKEN &&
          process.env.WHATSAPP_APP_SECRET &&
          process.env.WHATSAPP_PHONE_NUMBER_ID
        ),
        openaiConfigurado: Boolean(process.env.OPENAI_API_KEY),
      };
      const [audit] = await conexoes.query(
        `SELECT action, entity_type, entity_id, created_at FROM audit_log ORDER BY created_at DESC LIMIT 25`
      );
      resposta.json({
        banco: { online: true, versao: String(db.versao), conexaoId: Number(db.conexaoId) },
        configuracao,
        integracao: {
          whatsapp: configuracao.whatsappConfigurado ? 'configurada' : 'nao configurada',
          rotas: configuracao.googleRoutesConfigurado ? 'configurada' : 'nao configurada',
          openai: configuracao.openaiConfigurado ? 'configurada' : 'nao configurada',
        },
        atividadeRecente: audit.map(x => ({
          acao: x.action,
          entidade: x.entity_type,
          id: x.entity_id,
          quando: x.created_at,
        })),
      });
    } catch (e) {
      proximo(e);
    }
  });
  return r;
}

export { roteadorTecnico as technicalRouter };
