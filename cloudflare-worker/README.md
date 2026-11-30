# راه‌اندازی رایگان سرور پنی هوشمند (Cloudflare Worker)

برای اینکه تمام کاربران فاکس پلنر روزانه **۱۰ پیام رایگان** داشته باشند بدون اینکه کلید API تو داخل گیت‌هاب لو برود:

1. یک کلید رایگان Gemini از [Google AI Studio](https://aistudio.google.com/apikey) بگیر.
2. وارد [Cloudflare Dashboard](https://dash.cloudflare.com) شو و از بخش **Workers & Pages** یک Worker جدید بساز.
3. محتوای فایل `pni-ai-proxy.js` را داخل آن کپی و **Deploy** کن.
4. در تب **Settings → Variables and Secrets** همان Worker، یک Secret با نام `GEMINI_API_KEY` بساز و کلید Gemini را در آن قرار بده.
5. آدرس `https://...workers.dev` خودت را داخل فایل `src/data/seedData.ts` (فیلد `aiConfig.proxyUrl`) قرار بده.

کاربرانی که سهمیه ۱۰ پیام روزانه‌شان تمام شود یا بخواهند نامحدود استفاده کنند، می‌توانند داخل خود اپلیکیشن کلید شخصی Gemini / OpenAI / OpenRouter خودشان را وارد کنند.
