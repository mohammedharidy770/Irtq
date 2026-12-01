import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

const PAGE_LABELS: Record<string, string> = {
  home: 'الصفحة الرئيسية (الورد اليومي وخريطة الأوجه الـ٤٨ والمجسم ثلاثي الأبعاد)',
  surah: 'صفحة المصحف — سورة البقرة (القراءة، التفسير، اختبار الحفظ، المتشابهات، مؤقت الجلسة، ومشغل الشيخ الحصري)',
  tasmee3: 'صفحة التسميع (عداد ٣٣ مرة وتجاوز ١٠٠٪، مسبحة الارتقاء ثلاثية الأبعاد، ومواعيد السبت والاثنين والأربعاء)',
  adhkar: 'صفحة الأذكار اليومية (أقسام حصن المسلم ونسب الإنجاز)',
  'adhkar-details': 'صفحة تفاصيل الأذكار (عداد التكرار لكل ذكر)',
  achievements: 'صفحة الإنجازات والشارات والإحصائيات',
  favorites: 'صفحة المفضلة المحفوظة',
  notes: 'صفحة الملاحظات والفوائد التدبرية',
  settings: 'صفحة الإعدادات والحساب والمزامنة السحابية والنسخ الاحتياطي'
};

const SYSTEM_INSTRUCTION = `أنت "مرشد ارتقِ"، مساعد ذكي خفيف وودود داخل تطبيق "مَقْرَأَةُ ارْتَقِ" لحفظ وتلاوة وتسميع سورة البقرة والأذكار اليومية.
مهمتك مساعدة المستخدم الجديد أو الحالي على فهم الموقع بسرعة وبأسلوب واضح ومختصر ومشجع باللغة العربية.

معلومات الموقع الدقيقة التي تلتزم بها:
1. سورة البقرة مقسمة إلى ٤٨ وجهًا (من صفحة ٢ إلى صفحة ٤٩ بمصحف المدينة، ٢٨٦ آية).
2. صفحة المصحف (surah.html): تعرض الآيات بالرسم العثماني مع التفسير الميسر والجلالين والتدبر، ووضع "اختبار الحفظ" لإخفاء الكلمات، و"متشابهات سورة البقرة"، و"مؤقت الجلسة"، ومشغل صوتي للشيخ الحصري يمكن إخفاؤه وإظهاره بزر مخصص.
3. صفحة التسميع (tasmee3.html): عداد هدفه الأساسي ٣٣ مرة لكل وجه، ويستمر العداد بعد ٣٣ بلا سقف لتجاوز ١٠٠٪ وترسيخ الحفظ. أيام التسميع الرسمية هي السبت والاثنين والأربعاء فقط.
4. صفحة الأذكار (adhkar.html): أذكار الصباح والمساء والنوم وما بعد الصلاة والرقية الشرعية مع عداد لكل ذكر.
5. الروتين اليومي للحفظ والعبادة: متابعة صلاة الفجر، ورد التلاوة، ورد التسميع، أذكار الصباح والمساء، والتدبر، مع شريط روتين مخصص في كل صفحة.
6. تسجيل الدخول بحساب جوجل والمزامنة السحابية: يمكن للمستخدم تسجيل الدخول من الأعلى أو من الإعدادات لحفظ تقدمه ومزامنته بين الهاتف والكمبيوتر تلقائيًا.
7. التثبيت على الهاتف (PWA): يمكن تثبيت الموقع كتطبيق على أندرويد وآيفون عبر زر "تثبيت التطبيق".

أسلوب الرد:
- اجعل الرد قصيرًا وواضحًا (٣ إلى ٥ أسطر أو نقاط موجزة)، سهل الفهم لمن يدخل الموقع لأول مرة.
- لا تخترع أزرارًا أو ميزات غير موجودة في الوصف أعلاه.`;

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build'
        }
      }
    })
  : null;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16kb' }));

  app.post('/api/ai-guide', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: unknown;
        page?: unknown;
        history?: unknown;
      };

      const rawMessage = typeof body?.message === 'string' ? body.message.trim() : '';
      if (!rawMessage || rawMessage.length > 800) {
        return res.status(400).json({
          error: 'يرجى كتابة سؤال واضح لا يتجاوز ٨٠٠ حرف.'
        });
      }

      if (!aiClient) {
        return res.status(503).json({
          error: 'المساعد الذكي غير مفعّل حاليًا لعدم توفر مفتاح الخدمة على الخادم.'
        });
      }

      const pageKey = typeof body?.page === 'string' && body.page.length <= 40 ? body.page : 'home';
      const pageDesc = PAGE_LABELS[pageKey] || PAGE_LABELS.home;

      const safeHistory: Array<{ role: 'user' | 'model'; parts: Array<{ text: string }> }> = [];
      if (Array.isArray(body?.history)) {
        for (const item of body.history.slice(-6)) {
          if (
            item &&
            typeof item === 'object' &&
            'role' in item &&
            'text' in item &&
            (item.role === 'user' || item.role === 'model') &&
            typeof item.text === 'string' &&
            item.text.trim().length > 0 &&
            item.text.length <= 1200
          ) {
            safeHistory.push({
              role: item.role,
              parts: [{ text: item.text.trim() }]
            });
          }
        }
      }

      const userPrompt = `[الصفحة الحالية للمستخدم: ${pageDesc}]\nسؤال المستخدم: ${rawMessage}`;

      const contents = [
        ...safeHistory,
        {
          role: 'user' as const,
          parts: [{ text: userPrompt }]
        }
      ];

      let response = null;
      let lastError: unknown = null;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          response = await aiClient.models.generateContent({
            model: 'gemini-4-hydrogen',
            contents,
            config: {
              systemInstruction: SYSTEM_INSTRUCTION,
              thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
            }
          });
          break;
        } catch (err: unknown) {
          lastError = err;
          const st = (err as { status?: number })?.status;
          if ((st === 503 || st === 429) && attempt < 2) {
            await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
            continue;
          }
          throw err;
        }
      }

      const reply = (response?.text || '').trim();
      if (!reply) {
        if (lastError) throw lastError;
        return res.status(502).json({
          error: 'تعذر الحصول على رد واضح من المرشد الذكي، حاول مرة أخرى.'
        });
      }

      return res.json({ reply });
    } catch (error: unknown) {
      const errObj = error as { status?: number; message?: string };
      const status = typeof errObj?.status === 'number' && errObj.status >= 400 && errObj.status < 600 ? errObj.status : 500;
      console.error('AI Guide API error:', status, errObj?.message || error);
      return res.status(status).json({
        error:
          status === 429
            ? 'تم تجاوز حد الطلبات مؤقتًا، يرجى المحاولة بعد لحظات.'
            : status === 503
            ? 'المرشد الذكي غير متاح مؤقتًا، يرجى المحاولة بعد قليل.'
            : 'حدث خطأ مؤقت في المرشد الذكي، يرجى المحاولة بعد قليل.',
        status
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'mpa'
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Not found');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Maqraat Artaqi server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
