// =====================================================================
// Cron job: lembrete por e-mail de mensagens de chat ainda não lidas.
//
// Regras (para não gerar volume excessivo na API de e-mail):
//   - Cada mensagem recebe no MÁXIMO `chatNotifyMaxReminders` lembretes
//     (default 1), além do aviso imediato. 0 = só o aviso imediato.
//   - O lembrete sai `chatNotifyMinutes` minutos após o último aviso.
//   - Lembretes são AGRUPADOS por destinatário: 1 e-mail com o resumo de
//     todas as mensagens pendentes, e não 1 e-mail por mensagem.
//   - Só considera mensagens dos últimos 7 dias (mensagens antigas não lidas
//     não geram mais e-mail).
//   - Com `chatNotifyBusinessHours` ligado (default), só envia em horário
//     comercial (seg–sex, 8h–18h, Brasília). Fora disso, fica para o próximo
//     horário útil.
// Configurável em Parâmetros > E-mail.
// =====================================================================
import { prisma } from '../config/prisma.js';
import * as email from '../services/email.service.js';

const TICK_MS = 5 * 60_000; // checa a cada 5 min
const JANELA_DIAS = 7;
let _running = false;

async function tick() {
  if (_running) return;
  _running = true;
  try {
    const settings = await email.getSettingsSafe?.() || null;
    if (!settings) return;
    if (!settings.enabled || settings.notifyChat === false) return;
    const maxReminders = Number(settings.chatNotifyMaxReminders ?? 1);
    if (!(maxReminders > 0)) return;
    if (settings.chatNotifyBusinessHours !== false && !email.isHorarioComercialBR()) return;

    const minutes = Math.max(5, Number(settings.chatNotifyMinutes) || 15);
    const cutoff = new Date(Date.now() - minutes * 60_000);
    const janela = new Date(Date.now() - JANELA_DIAS * 24 * 60 * 60_000);

    const msgs = await prisma.message.findMany({
      where: {
        readAt: null,
        createdAt: { lt: cutoff, gte: janela },
        chatNotifyCount: { lt: maxReminders },
        OR: [{ lastChatNotifiedAt: null }, { lastChatNotifiedAt: { lt: cutoff } }],
      },
      select: {
        id: true, toUserId: true,
        from: { select: { id: true, name: true } },
        to:   { select: { id: true, name: true, email: true, active: true, receberEmails: true } },
      },
      take: 500,
      orderBy: { createdAt: 'asc' },
    });

    // Agrupa por destinatário
    const porDest = new Map();
    for (const m of msgs) {
      if (!porDest.has(m.toUserId)) porDest.set(m.toUserId, { to: m.to, mensagens: [] });
      porDest.get(m.toUserId).mensagens.push(m);
    }

    for (const { to, mensagens } of porDest.values()) {
      const ids = mensagens.map(m => m.id);
      try {
        if (to?.active && to.email && to.receberEmails !== false) {
          await email.notifyChatReminderDigest({ toUser: to, mensagens });
        }
      } catch (e) {
        console.error('[chat-reminders] falha pro destinatário', to?.id, ':', e.message);
      }
      // Conta o lembrete mesmo se o destinatário não recebe e-mail / falhou,
      // pra não ficar tentando de novo a cada tick.
      await prisma.message.updateMany({
        where: { id: { in: ids } },
        data: { lastChatNotifiedAt: new Date(), chatNotifyCount: { increment: 1 } },
      }).catch(e => console.error('[chat-reminders] update falhou:', e.message));
    }
  } catch (e) {
    console.error('[chat-reminders] tick falhou:', e.message);
  } finally {
    _running = false;
  }
}

let _interval = null;
export function startChatRemindersJob() {
  if (_interval) return;
  console.log('[chat-reminders] iniciado (tick a cada 5 min)');
  _interval = setInterval(tick, TICK_MS);
  // primeira passada em 60s pra não rodar logo no boot
  setTimeout(tick, 60_000);
}

export function stopChatRemindersJob() {
  if (_interval) { clearInterval(_interval); _interval = null; }
}
