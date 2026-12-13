# 🌱 SATA — Sistema de Alerta Temprana Agrícola

SATA es una plataforma de **Agricultura de Precisión e Inteligencia Agrícola** que funciona como un "guardián digital" 24/7 para proteger cultivos de alto valor (flores, bayas como fresas y arándanos, y uvas para vino) frente a riesgos climáticos críticos.

🌐 **Demo:** [sata-app-nine.vercel.app](https://sata-app-nine.vercel.app)

![Dashboard de SATA](docs/dashboard.webp)

## 🎯 ¿Qué problema resuelve?

En la agricultura protegida y de exportación, depender de rondas de vigilancia manual (ronderos) con termómetros físicos es un proceso costoso, impreciso y propenso a errores humanos que suele alertar cuando el daño ya ocurrió. SATA reemplaza la incertidumbre por monitoreo automatizado en tiempo real para mitigar tres amenazas que pueden destruir una cosecha en horas:

- **Heladas nocturnas:** Temperaturas bajo cero capaces de "quemar" flores y brotes tiernos de forma irreversible.
- **Estrés por calor:** Olas térmicas que frenan el crecimiento, degradan la calidad del producto y reducen su valor comercial.
- **Exceso de humedad:** Condiciones que detonan enfermedades fúngicas y provocan el rechazo de lotes completos en mercados internacionales.

## 🦠 Patógenos y Predicción con IA (Botrytis / Moho Gris)

Uno de los dolores más frecuentes y costosos para los productores es el rechazo de contenedores por **Moho Gris (*Botrytis cinerea*)**, un hongo que prolifera en ambientes con alta humedad.

Para pasar de un enfoque reactivo a uno preventivo, SATA incluye un módulo de **Predicciones AI & Prevención**:

- Analiza continuamente la telemetría histórica y en tiempo real de temperatura y humedad para anticipar brotes de Botrytis con **48 a 72 horas de antelación**.
- Detecta "ventanas de riesgo" (por ejemplo, humedad superior al 80% con temperaturas moderadas), calcula el nivel de probabilidad (Bajo, Moderado, Alto) y genera mapas de calor de 24 horas junto con gráficos de correlación de zona de peligro.
- Entrega recomendaciones accionables generadas por IA (como aumentar la ventilación de inmediato o aplicar fungicidas preventivos) aplicables a cultivos como fresas, tomates, flores y cannabis.

## 💰 Impacto Económico

- **Protección de la inversión y exportaciones:** Evita pérdidas catastróficas por heladas nocturnas y reduce el rechazo de cargamentos en mercados exigentes como Estados Unidos.
- **Optimización de costos operativos:** Al alertar únicamente cuando existe riesgo real y anticipar brotes fúngicos, reduce el desperdicio de agua, energía y agroquímicos mediante aplicaciones preventivas eficientes.
- **Respaldo para aseguradoras y auditorías:** Almacena un historial climático completo y genera reportes exportables en PDF y Excel, útiles como evidencia técnica ante aseguradoras, certificadoras y gerencia.

## ⚙️ ¿Cómo funciona?

1. **Vigila (IoT):** Sensores industriales LoRaWAN a batería (ej. Dragino LHT65N) miden temperatura, humedad y nivel de batería, enviando los datos por radio a un Gateway con respaldo 4G/LTE hacia The Things Network, que los entrega a la nube mediante Webhooks.
2. **Piensa (Motor de Reglas e IA):** Compara cada lectura con los umbrales configurados por el Jefe de Cultivo usando una lógica de estado (alerta nueva, resuelta, recordatorio) para evitar saturación y falsas alarmas.
3. **Alerta (Multicanal):** En menos de 90 segundos desde la detección, despacha notificaciones simultáneas a grupos de trabajo y contactos configurados.

## 🛠️ Stack Tecnológico

La aplicación web está construida bajo una arquitectura **SPA (Single Page Application)** con un stack Full-Stack moderno:

- **Frontend:** React, TypeScript, Vite y Tailwind CSS (diseño Bento Grid en modo oscuro).
- **Visualización y UI:** Recharts (gráficos de tendencia), Framer Motion, Lucide React, Radix UI y `jsPDF` + `html2canvas` para exportación de reportes.
- **Backend y Base de Datos:** Supabase con PostgreSQL y seguridad RLS (Row Level Security) para aislar la información de cada finca, más respaldo local en Local Storage.
- **Inteligencia Artificial y Mensajería:** Google Gemini AI (`@google/genai`) para predicción de enfermedades, Telegram Bot API para alertas grupales en tiempo real y Resend para correos y reportes programados (con soporte arquitectónico para canales como SMS, WhatsApp y llamadas de voz vía Twilio/Meta).
- **Hardware y Conectividad:** Sensores industriales LoRaWAN y Gateways con respaldo 4G/LTE integrados vía The Things Network.

## 🚀 Ejecutar en local

Requiere Node.js.

```bash
npm install
npm run dev
```

Antes de iniciar, crea un archivo `.env.local` con las variables indicadas en [`.env.example`](.env.example).
