import "server-only";
import { db } from "../db";

/** Write to the automation log (shown in the dashboard). Never throws. */
export async function log(jobId, level, message, data) {
  try {
    await db.automationLog.create({ data: { jobId: jobId || null, level, message: String(message).slice(0, 2000), data: data ?? undefined } });
  } catch (e) {
    console.error("[seo] could not write log:", e.message);
  }
  if (level === "error") console.error(`[seo] ${message}`);
}

/** Tell the team about something that needs attention (Telegram, if configured). */
export async function notify(text) {
  const token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chat) return false;
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: `EMS SEO engine\n${text}`.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(10000),
    });
    return res.ok;
  } catch {
    return false;
  }
}
