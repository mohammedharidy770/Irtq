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
  home: 'الصفحة الرئيسية (الورد اليومي، مواقيت وتتبّع الصلوات الخمس، وخريطة السور والأوجه والمجسم ثلاثي الأبعاد)',
  surah: 'صفحة المصحف الشريف كاملًا (١١٤ سورة، ٦٠٤ صفحات، ٣٠ جزءًا، التفسير، اختبار الحفظ، المتشابهات، المظهر العثماني الدافئ، ومشغل الشيخ الحصري)',
  prayers: 'صفحة مواقيت وتتبّع الصلوات الخمس (تحديد الموقع تلقائيًا بـ GPS أو المدينة، طرق الحساب الفلكية، اتجاه القبلة، والتنبيه الذكي للأذكار حسب الوقت)',
  tasmee3: 'صفحة التسميع (عداد ٣٣ مرة وتجاوز ١٠٠٪ لأي سورة ووجه في القرآن، مسبحة الارتقاء ثلاثية الأبعاد، ومواعيد السبت والاثنين والأربعاء)',
  adhkar: 'صفحة الأذكار اليومية (أقسام حصن المسلم ونسب الإنجاز)',
  'adhkar-details': 'صفحة تفاصيل الأذكار (عداد التكرار لكل ذكر)',
  achievements: 'صفحة الإنجازات والشارات والإحصائيات الشاملة للقرآن الكريم والأذكار والصلوات',
  favorites: 'صفحة المفضلة المحفوظة',
  notes: 'صفحة الملاحظات والفوائد التدبرية المرتبطة بالسور والآيات',
  settings: 'صفحة الإعدادات والحساب والمظهر (الليلي، النهاري، الورق العثماني) والمزامنة السحابية والنسخ الاحتياطي'
};

const SYSTEM_INSTRUCTION = `أنت "مرشد ارتقِ"، مساعد ذكي خفيف وودود داخل تطبيق "مَقْرَأَةُ ارْتَقِ" لحفظ وتلاوة وتسميع القرآن الكريم كاملًا والأذكار اليومية ومتابعة الصلاة.
مهمتك مساعدة المستخدم الجديد أو الحالي على فهم الموقع بسرعة وبأسلوب واضح ومختصر ومشجع باللغة العربية.

معلومات الموقع الدقيقة التي تلتزم بها:
1. المصحف الشريف كاملًا: يضم جميع السور الـ ١١٤ (من الفاتحة إلى الناس، ٦٠٤ صفحات بمصحف المدينة النبوية، ٣٠ جزءًا، ٦٢٣٦ آية).
2. صفحة المصحف (surah.html): تعرض الآيات بالرسم العثماني مع التنقل بالسورة أو الجزء أو رقم الصفحة (١–٦٠٤) أو السحب الأفقي على الهاتف، وعلامات الأحزاب والأرباع، ومظهر الورق العثماني الدافئ (بيج) بجانب الليلي والنهاري، والتفسير الميسر والجلالين والتدبر، واختبار الحفظ، والمتشابهات، ومؤقت الجلسة، ومشغل صوتي للشيخ الحصري.
3. صفحة مواقيت وتتبع الصلاة (prayers.html): تعرض الصلوات الخمس اليومية والعداد التنازلي للصلاة القادمة، وتدعم تحديد الموقع بالـ GPS أو اختيار المدينة وطريقة الحساب ومذهب العصر، وبوصلة اتجاه القبلة، مع سجل الالتزام لآخر ٧ أيام.
4. النظام الذكي للتوقيت الروحي: يربط التوقيت بمواقيت الصلاة اليومية تلقائيًا (يقترح أذكار الصباح بعد الفجر، وأذكار المساء بعد العصر، وأذكار النوم بعد العشاء).
5. صفحة التسميع (tasmee3.html): تتيح اختيار أي سورة من ١١٤ سورة وأي وجه أو إنشاء مقطع مخصص، مع عداد هدفه الأساسي ٣٣ مرة لكل وجه، ويستمر العداد بعد ٣٣ بلا سقف لتجاوز ١٠٠٪ وترسيخ الحفظ. أيام التسميع الرسمية هي السبت والاثنين والأربعاء فقط.
6. صفحة الأذكار (adhkar.html): أذكار الصباح والمساء والنوم وما بعد الصلاة والرقية الشرعية مع عداد لكل ذكر.
7. تسجيل الدخول بحساب جوجل والمزامنة السحابية والتثبيت على الهاتف (PWA): يمكن المزامنة بين الأجهزة وتثبيت التطبيق من الأعلى أو الإعدادات.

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
    app.get('/service-worker.js', (_req: Request, res: Response) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      return res.sendFile(path.join(distDir, 'service-worker.js'));
    });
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
