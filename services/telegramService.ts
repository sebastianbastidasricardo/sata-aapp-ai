


export const sendTelegramMessage = async (chatId: string, message: string): Promise<{ success: boolean; message: string }> => {
    console.log(`[Telegram Service] Intentando enviar a Chat ID: ${chatId}`);

    try {
        const res = await fetch('/api/telegram', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                chatId,
                message
            }),
        });

        if (res.ok) {
            const data = await res.json();
            console.log('✅ Mensaje de Telegram enviado:', data);
            return { success: true, message: 'Mensaje enviado exitosamente.' };
        } else {
            const errorData = await res.json();
            console.error('❌ Error API Telegram:', errorData);
            return { success: false, message: `Error Telegram: ${errorData.description || 'Desconocido'}` };
        }
    } catch (error: any) {
        console.error('Error Crítico de Red (Telegram):', error);
        return { 
            success: false, 
            message: `Error de conexión: ${error.message || 'Desconocido'}` 
        };
    }
};
