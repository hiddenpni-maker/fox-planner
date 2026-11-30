import { applyTextTone } from '../i18n/textTones';
import type { LanguageCode, ReminderItem, ReminderTone, TextToneId } from '../types/planner';

/** Builds cute, friendly, personality-driven reminder titles and messages. */
export function buildPlayfulReminderCopy(
  reminder: Pick<ReminderItem, 'title' | 'details' | 'tone'>,
  lang: LanguageCode,
  textTone: TextToneId = 'standard'
): { title: string; body: string } {
  const customDetail = reminder.details?.trim();
  const tone: ReminderTone = reminder.tone;

  if (lang === 'fa') {
    if (tone === 'playful') {
      return {
        title: applyTextTone(`🦊 تق‌تق! پنی ساعت رو چک کرد: ${reminder.title}`, textTone, 'fa'),
        body: applyTextTone(
          customDetail
            ? `${customDetail} — یه قهوه بردار و بریم انجامش بدیم ✨`
            : 'فقط کافیه همین الان ۵ دقیقه اولش رو شروع کنی؛ پنی هوات رو داره 🐾',
          textTone,
          'fa'
        ),
      };
    }
    if (tone === 'motivating') {
      return {
        title: applyTextTone(`🔥 وقت درخشیدنه: ${reminder.title}`, textTone, 'fa'),
        body: customDetail || applyTextTone('هر دقیقه‌ی امروز آینده‌ت رو می‌سازه. بزن بریم با تمرکز کامل!', textTone, 'fa'),
      };
    }
    return {
      title: applyTextTone(`🌿 یادآوری آرام: ${reminder.title}`, textTone, 'fa'),
      body: customDetail || applyTextTone('یک نفس عمیق بکش و با آرامش سراغ برنامه‌ت برو 🦊', textTone, 'fa'),
    };
  }

  if (tone === 'playful') {
    return {
      title: `🦊 Knock-knock! Pni clock check: ${reminder.title}`,
      body: customDetail || 'Just do the first 5 minutes—Pni is cheering for you!',
    };
  }
  if (tone === 'motivating') {
    return {
      title: `🔥 Focus Time: ${reminder.title}`,
      body: customDetail || 'Small focused blocks stack into unstoppable progress. Let’s go!',
    };
  }
  return {
    title: `🌿 Gentle Reminder: ${reminder.title}`,
    body: customDetail || 'Take one calm breath and glide smoothly into your plan.',
  };
}
