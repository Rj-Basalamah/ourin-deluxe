/**
 * ourin-send.js — Jembatan AIRich (MB.js) untuk plugin rich HTML standalone
 * (catur.js / profilecard.js / play2.js & teman-temannya)
 *
 * Plugin-plugin tersebut dikodekan untuk bot yang punya:
 *   conn.sendAIRich(jid, builderFn, opts)  -> kirim pesan AIRich
 *   conn.builders.AIRich                   -> class builder (new AIRich(conn))
 *
 * Bot GetoDeluxe belum punya dua hal itu, jadi file ini yang menyediakannya
 * DI ATAS src/lib/MB.js (jantung rich HTML). Cukup panggil:
 *
 *   import { attachRich } from '../../src/lib/ourin-send.js';
 *   ...
 *   async function handler(m, { sock }) {
 *     const conn = sock || m.conn;
 *     attachRich(conn);            // <- sekali saja di awal handler
 *     ...
 *   }
 *
 * attachRich idempotent: menempel di objek conn yang SAMA setiap pesan,
 * jadi setelah pesan pertama, method-nya sudah ada untuk seluruh aplikasi.
 */

import crypto from 'crypto';
import MB from './MB.js';

const AIRich = MB.AIRich;

/**
 * Pasang conn.sendAIRich + conn.builders.AIRich ke objek conn (idempotent).
 * Aman dipanggil berulang setiap handler; kalau method sudah ada, dilewati.
 */
export function attachRich(conn) {
        if (!conn || typeof conn.relayMessage !== 'function') return conn;

        if (!conn.builders) conn.builders = {};
        if (!conn.builders.AIRich) {
                // Subclass tipis: kalau plugin lupa kirim client, fallback ke conn ini.
                conn.builders.AIRich = class extends AIRich {
                        constructor(client, opts) {
                                super(client || conn, opts);
                        }
                };
        }

        if (typeof conn.sendAIRich !== 'function') {
                conn.sendAIRich = async (jid, builderFn, opts = {}) => {
                        const rich = new AIRich(conn);
                        if (typeof builderFn === 'function') {
                                await builderFn(rich);
                        }
                        return rich.send(jid, opts);
                };
        }

        return conn;
}

/** Versi fungsi: sendAIRich(conn, jid, (r) => { r.addText('..') }, opts) */
export async function sendAIRich(conn, jid, builderFn, opts = {}) {
        attachRich(conn);
        return conn.sendAIRich(jid, builderFn, opts);
}

/**
 * Relay content rich mentah (punya messageContextInfo + botForwardedMessage)
 * lalu langsung EDIT via protocolMessage type 14 — pola yang sama dipakai
 * plugin-plugin rich HTML supaya chat tidak nampak "ngelag".
 *
 * Dipakai oleh profilecard.js (sendProfileHtml/sendEntityCard).
 */
export async function relayRichWithEdit(conn, jid, content, opts = {}) {
        const messageId =
                content?.messageContextInfo?.botMetadata?.botResponseId || crypto.randomUUID();

        await conn.relayMessage(jid, content, { messageId, ...opts });
        // Bentuk edit mengikuti MB.js AIRich.buildEdit(): protocolMessage dibungkus
        // botForwardedMessage.message (flavor edit pesan bot Meta AI).
        await conn.relayMessage(
                jid,
                {
                        botForwardedMessage: {
                                message: {
                                        protocolMessage: {
                                                key: { remoteJid: jid, fromMe: true, id: messageId },
                                                type: 14,
                                                editedMessage: content,
                                                timestampMs: Date.now(),
                                        },
                                },
                        },
                },
                { additionalAttributes: { edit: '1' } }
        );

        return messageId;
}

export default { attachRich, sendAIRich, relayRichWithEdit };
