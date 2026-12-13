import type { Request, Response } from 'express';
import { createClient } from '@supabase/supabase-js';

// El token del bot vive solo aquí, en el servidor. El navegador nunca lo recibe.
export default async function telegramHandler(req: Request, res: Response) {
    const token = process.env.TELEGRAM_BOT_TOKEN || process.env.VITE_TELEGRAM_BOT_TOKEN;

    // Estado de las integraciones para el panel técnico, sin exponer claves.
    if (req.method === 'GET') {
        let telegram = 'No Configurado (Falta Token)';
        if (token) {
            try {
                const check = await fetch(`https://api.telegram.org/bot${token}/getMe`);
                const data: any = await check.json();
                telegram = data.ok ? 'Operativo' : 'Error de Autenticación';
            } catch {
                telegram = 'Error de Conexión';
            }
        }
        const resend = process.env.VITE_RESEND_API_KEY
            ? 'Configurado (API Key Activa)'
            : 'No Configurado (Falta API Key)';
        return res.status(200).json({ telegram, resend });
    }

    if (req.method !== 'POST') {
        return res.status(405).json({ description: 'Method not allowed' });
    }

    try {
        const { chatId, message } = req.body || {};
        if (!chatId || typeof message !== 'string' || !message) {
            return res.status(400).json({ description: 'Faltan el chat o el mensaje.' });
        }
        if (!token) {
            return res.status(500).json({ description: 'Falta el Token del Bot de Telegram en el servidor.' });
        }

        const supabaseUrl = process.env.VITE_SUPABASE_URL;
        const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY;
        if (!supabaseUrl || !supabaseKey) {
            return res.status(500).json({ description: 'Falta la configuración de Supabase en el servidor.' });
        }

        // Solo se escribe a grupos registrados en SATA.
        const supabase = createClient(supabaseUrl.trim(), supabaseKey.trim(), {
            auth: { autoRefreshToken: false, persistSession: false }
        });
        const { data: groups, error } = await supabase
            .from('telegram_groups')
            .select('id')
            .eq('chat_id', String(chatId))
            .limit(1);
        if (error) {
            console.error('Error al validar el grupo de Telegram:', error.message);
            return res.status(500).json({ description: 'No se pudo validar el grupo.' });
        }
        if (!groups || groups.length === 0) {
            return res.status(403).json({ description: 'El grupo no está registrado en SATA.' });
        }

        const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text: message, parse_mode: 'HTML' }),
        });
        return res.status(response.status).json(await response.json());
    } catch (error: any) {
        console.error('Error al enviar a Telegram:', error?.message);
        return res.status(500).json({ description: 'Error de conexión con Telegram.' });
    }
}
