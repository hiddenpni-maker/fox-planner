import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  Modal,
  Platform,
  ScrollView,
  Share,
  StyleSheet,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text, TextInput } from './FoxText';
import { FoxMascot } from './FoxMascot';
import { RELEASE_CONFIG } from '../config/releaseConfig';
import { useResponsiveLayout } from '../hooks/useResponsiveLayout';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import type { AiProviderId } from '../types/planner';
import { toDateKey } from '../utils/dateUtils';
import {
  type AiChatMessage,
  buildPniStudyContext,
  getAiQuotaStatus,
  probeProviderModels,
  PROVIDER_MODEL_PRESETS,
  type ModelProbeResult,
  sendPniAiMessage,
} from '../utils/pniAi';
import { getFoxRank } from '../utils/rewards';

interface PniAiModalProps {
  visible: boolean;
  onClose: () => void;
}

/** Interactive Pni AI Study Assistant supporting Free Daily Quota + Unlimited Personal API Key (BYOK). */
async function copyMessageText(text: string): Promise<boolean> {
  if (Platform.OS === 'web') {
    try {
      const nav = (globalThis as unknown as { navigator?: { clipboard?: { writeText?: (t: string) => Promise<void> } } }).navigator;
      if (nav?.clipboard?.writeText) {
        await nav.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const doc = (globalThis as unknown as {
        document?: {
          createElement: (tag: string) => { value: string; style: Record<string, string>; select: () => void; remove: () => void };
          body: { appendChild: (el: unknown) => void };
          execCommand: (cmd: string) => boolean;
        };
      }).document;
      if (doc) {
        const ta = doc.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        doc.body.appendChild(ta);
        ta.select();
        const ok = doc.execCommand('copy');
        ta.remove();
        return ok;
      }
    } catch {
      return false;
    }
    return false;
  }
  try {
    await Share.share({ message: text });
    return true;
  } catch {
    return false;
  }
}

/** Renders simple **bold** markdown segments cleanly inside chat bubbles. */
function renderInlineBoldText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  if (parts.length === 1) return text;
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <Text key={`b-${idx}`} rawTone style={{ fontWeight: '900' }}>
          {part.slice(2, -2)}
        </Text>
      );
    }
    return part;
  });
}

export function PniAiModal({ visible, onClose }: PniAiModalProps) {
  const { state, theme, isRTL, updateAiConfig, recordFreeAiUsage } = useFoxStore();
  const { isWide, modalMaxWidth } = useResponsiveLayout();
  const lang = state.language;
  const todayKey = toDateKey();
  const foxRank = useMemo(() => getFoxRank(state.foxPoints), [state.foxPoints]);

  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome-pni',
      role: 'assistant',
      text:
        lang === 'fa'
          ? 'درود! من پنی هوشمند هستم. وسط مطالعه هر سوالی برات پیش اومد، از توضیح ساده مبحث درسی تا طراحی سوال از جزوه‌هات، همین‌جا بپرس!'
          : 'Greetings! I am Pni AI. Ask me any study question, request a quiz from your notes, or plan your day!',
      createdAt: Date.now(),
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [copiedMsgId, setCopiedMsgId] = useState<string | null>(null);
  const [probingModels, setProbingModels] = useState(false);
  const [probeResults, setProbeResults] = useState<Record<string, ModelProbeResult>>({});
  const [includeContext, setIncludeContext] = useState(true);
  const [configOpen, setConfigOpen] = useState(false);

  // Local draft fields for AI config panel
  const [modeDraft, setModeDraft] = useState(state.aiConfig.mode);
  const [providerDraft, setProviderDraft] = useState<AiProviderId>(state.aiConfig.provider);
  const [keyDraft, setKeyDraft] = useState(state.aiConfig.userApiKey);
  const [modelDraft, setModelDraft] = useState(state.aiConfig.model);
  const [proxyDraft, setProxyDraft] = useState(state.aiConfig.proxyUrl);

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const quota = useMemo(() => getAiQuotaStatus(state.aiConfig, todayKey), [state.aiConfig, todayKey]);
  const isCloudConnected =
    (state.aiConfig.mode === 'byok' && state.aiConfig.userApiKey.trim().length >= 10) ||
    (state.aiConfig.mode === 'free_proxy' && (state.aiConfig.proxyUrl.trim() || RELEASE_CONFIG.pniAiProxyUrl?.trim() || '').startsWith('https://'));

  const openConfigPanel = () => {
    setModeDraft(state.aiConfig.mode);
    setProviderDraft(state.aiConfig.provider);
    setKeyDraft(state.aiConfig.userApiKey);
    setModelDraft(state.aiConfig.model);
    setProxyDraft(state.aiConfig.proxyUrl);
    setConfigOpen(true);
  };

  const handleSaveConfig = () => {
    updateAiConfig({
      ...state.aiConfig,
      mode: modeDraft,
      provider: providerDraft,
      userApiKey: keyDraft.trim(),
      model: modelDraft.trim(),
      proxyUrl: proxyDraft.trim(),
    });
    setConfigOpen(false);
  };

  const handleSend = async (customText?: string, replaceErrorId?: string) => {
    const text = (customText ?? input).trim();
    if (!text || loading) return;

    if (quota.isExhausted) {
      setMessages((prev) => [
        ...prev,
        {
          id: `quota-${Date.now()}`,
          role: 'assistant',
          text:
            lang === 'fa'
              ? 'سهمیه رایگان امروزت (۱۰ پیام) تموم شده! برای استفاده نامحدود، از آیکون تنظیمات بالا حالت «کلید شخصی (نامحدود)» رو فعال کن و کلید Gemini یا OpenAI خودت رو وارد کن.'
              : 'Your 10 free daily messages are used up! Tap Settings above to switch to Unlimited Personal Key mode.',
          createdAt: Date.now(),
        },
      ]);
      return;
    }

    const baseHistory = replaceErrorId
      ? messages.filter((item) => item.id !== replaceErrorId)
      : messages;

    if (replaceErrorId) {
      setMessages(baseHistory);
    } else {
      const userMsg: AiChatMessage = {
        id: `u-${Date.now()}`,
        role: 'user',
        text,
        createdAt: Date.now(),
      };
      setMessages([...baseHistory, userMsg]);
      setInput('');
    }
    setLoading(true);

    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);

    const cleanHistoryForApi = baseHistory.filter((item) => !item.isError);
    const studyContext = includeContext ? buildPniStudyContext(state, todayKey) : undefined;
    const res = await sendPniAiMessage({
      aiConfig: state.aiConfig,
      lang,
      history: cleanHistoryForApi,
      userMessage: text,
      studyContext,
      textTone: state.textTone ?? 'standard',
    });

    setLoading(false);
    if (res.ok) {
      if (state.aiConfig.mode === 'free_proxy' && isCloudConnected) {
        recordFreeAiUsage(todayKey);
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: res.reply,
          createdAt: Date.now(),
          retryPrompt: text,
        },
      ]);
    } else {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: res.error,
          createdAt: Date.now(),
          isError: true,
          retryPrompt: text,
        },
      ]);
    }
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
  };

  const handleProbeModels = async () => {
    if (probingModels || !keyDraft.trim()) return;
    setProbingModels(true);
    setProbeResults({});
    const results = await probeProviderModels(providerDraft, keyDraft);
    const map: Record<string, ModelProbeResult> = {};
    results.forEach((r) => {
      map[r.model] = r;
    });
    setProbeResults(map);
    // Auto-select the fastest working model!
    const fastest = results.filter((r) => r.ok).sort((a, b) => a.latencyMs - b.latencyMs)[0];
    if (fastest) {
      setModelDraft(fastest.model);
    }
    setProbingModels(false);
  };

  const handleCopyMessage = async (msgId: string, text: string) => {
    const ok = await copyMessageText(text);
    if (ok) {
      setCopiedMsgId(msgId);
      setTimeout(() => {
        setCopiedMsgId((curr) => (curr === msgId ? null : curr));
      }, 1800);
    }
  };

  const quickPrompts =
    lang === 'fa'
      ? [
          'برنامه امروز منو با توجه به حالم اولویت‌بندی کن',
          'از آخرین جزوه‌ام ۳ سوال امتحانی بساز',
          'یک روش سریع برای تمرکز الانم بگو',
        ]
      : [
          'Prioritize my tasks today based on my mood',
          'Create 3 quiz questions from my latest note',
          'Give me a quick technique to regain focus',
        ];

  if (!visible) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.dialog,
            {
              backgroundColor: theme.surface,
              borderColor: theme.border,
              maxWidth: isWide ? 640 : modalMaxWidth,
              height: isWide ? '84%' : '90%',
            },
          ]}
        >
          {/* Header */}
          <View
            style={[
              styles.header,
              {
                borderBottomColor: theme.border,
                flexDirection: isRTL ? 'row-reverse' : 'row',
              },
            ]}
          >
            <View style={[styles.headerLeft, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
              <FoxMascot mood="study" size={40} theme={theme} level={foxRank.tier} />
              <View>
                <Text style={{ color: theme.text, fontSize: 15.5, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                  {lang === 'fa' ? 'پنی هوشمند (Pni AI)' : 'Pni AI Study Assistant'}
                </Text>
                <Text style={{ color: quota.mode === 'byok' ? theme.success : isCloudConnected ? theme.primary : theme.warning, fontSize: 11, fontWeight: '800', textAlign: isRTL ? 'right' : 'left' }}>
                  {quota.mode === 'byok'
                    ? lang === 'fa'
                      ? 'متصل • حالت نامحدود (کلید شخصی)'
                      : 'Connected • Unlimited (Personal Key)'
                    : isCloudConnected
                    ? lang === 'fa'
                      ? `سهمیه رایگان امروز: ${localizeDigits(quota.remaining, 'fa')} از ${localizeDigits(quota.limit, 'fa')} پیام`
                      : `Free daily quota: ${quota.remaining}/${quota.limit} left`
                    : lang === 'fa'
                    ? 'حالت آفلاین • برای اتصال رایگان روی دکمه راهنما بزن'
                    : 'Offline Coach • Tap key icon for 1-min free AI setup'}
                </Text>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TouchableOpacity
                onPress={() => (configOpen ? setConfigOpen(false) : openConfigPanel())}
                style={[styles.iconPill, { backgroundColor: configOpen ? theme.primarySoft : theme.surfaceElevated, borderColor: theme.border }]}
              >
                <Ionicons name="key-outline" size={16} color={configOpen ? theme.primary : theme.textSecondary} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={onClose}
                style={[styles.iconPill, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
              >
                <Ionicons name="close" size={18} color={theme.text} />
              </TouchableOpacity>
            </View>
          </View>

          {configOpen ? (
            /* AI Mode & Personal Key Settings Panel */
            <ScrollView contentContainerStyle={styles.configBody} showsVerticalScrollIndicator={false}>
              <Text style={{ color: theme.text, fontSize: 15, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                {lang === 'fa' ? 'تنظیمات اتصال هوش مصنوعی پنی' : 'Pni AI Connection Settings'}
              </Text>
              <Text style={{ color: theme.textMuted, fontSize: 12, lineHeight: 19, textAlign: isRTL ? 'right' : 'left' }}>
                {lang === 'fa'
                  ? 'می‌توانی از سهمیه رایگان روزانه (۱۰ پیام در روز) استفاده کنی، یا اگر استفاده حرفه‌ای/نامحدود می‌خواهی کلید API شخصی خودت را وارد کنی (کلید فقط روی دستگاه خودت ذخیره می‌شود).'
                  : 'Use the free daily quota (10 messages/day) or enter your personal API key for unlimited use (stored locally on your device only).'}
              </Text>

              {/* Mode Switch */}
              <View style={[styles.modeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                {([
                  { id: 'free_proxy' as const, fa: 'رایگان روزانه (۱۰ پیام)', en: 'Free Daily (10/day)' },
                  { id: 'byok' as const, fa: 'کلید شخصی (نامحدود)', en: 'Personal Key (Unlimited)' },
                ]).map((m) => {
                  const active = modeDraft === m.id;
                  return (
                    <TouchableOpacity
                      key={m.id}
                      onPress={() => setModeDraft(m.id)}
                      style={[
                        styles.modeBtn,
                        {
                          backgroundColor: active ? theme.primarySoft : theme.surfaceElevated,
                          borderColor: active ? theme.primary : theme.border,
                        },
                      ]}
                    >
                      <Text style={{ color: active ? theme.primary : theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                        {lang === 'fa' ? m.fa : m.en}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              {modeDraft === 'byok' ? (
                <>
                  <View style={[styles.guideCard, { backgroundColor: theme.infoSoft, borderColor: `${theme.info}55` }]}>
                    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                      <Ionicons name="key-outline" size={16} color={theme.info} />
                      <Text style={{ color: theme.info, fontSize: 12.5, fontWeight: '900' }}>
                        {lang === 'fa'
                          ? providerDraft === 'gemini'
                            ? 'آموزش گام‌به‌گام گرفتن کلید رایگان Google Gemini:'
                            : providerDraft === 'openrouter'
                            ? 'آموزش گام‌به‌گام گرفتن کلید OpenRouter:'
                            : 'آموزش گام‌به‌گام گرفتن کلید OpenAI (ChatGPT):'
                          : 'Step-by-Step API Key Setup Guide:'}
                      </Text>
                    </View>

                    {providerDraft === 'gemini' ? (
                      <Text style={{ color: theme.textSecondary, fontSize: 11.5, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa'
                          ? 'گام ۱: روی دکمه «باز کردن Google AI Studio» در زیر بزن و با اکانت جیمیل وارد شو (در صورت نیاز فیلترشکن روشن باشد).\nگام ۲: روی دکمه آبی «Create API key» کلیک کن و گزینه «Create API key in new project» را بزن.\nگام ۳: کلید ساخته‌شده (که با AIza شروع می‌شود) را کپی کن.\nگام ۴: برگرد همین‌جا، کلید را در کادر «کلید API شخصی» پیست کن و «ذخیره تنظیمات» را بزن.\nامنیت: این کلید فقط روی همین دستگاه ذخیره می‌شود و در بکاپ‌ها هم قرار نمی‌گیرد.'
                          : 'Step 1: Open Google AI Studio below and sign in with Gmail.\nStep 2: Click "Create API key" -> "Create API key in new project".\nStep 3: Copy the key starting with AIza...\nStep 4: Paste it in the Personal API Key box below and tap Save.'}
                      </Text>
                    ) : providerDraft === 'openrouter' ? (
                      <Text style={{ color: theme.textSecondary, fontSize: 11.5, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa'
                          ? 'گام ۱: روی دکمه «باز کردن OpenRouter» بزن و رایگان ثبت‌نام کن.\nگام ۲: در صفحه Keys روی «Create Key» بزن و یک نام دلخواه (مثلاً FoxPlanner) بنویس.\nگام ۳: کد ساخته‌شده (شروع با sk-or-...) را کپی کن و در کادر زیر پیست کن.\nگام ۴: روی «ذخیره تنظیمات» بزن (مدل‌های رایگان هم در OpenRouter در دسترس هستند).'
                          : 'Step 1: Open OpenRouter Keys below and sign in.\nStep 2: Click "Create Key" and name it FoxPlanner.\nStep 3: Copy the sk-or-... key, paste it below, and tap Save.'}
                      </Text>
                    ) : (
                      <Text style={{ color: theme.textSecondary, fontSize: 11.5, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa'
                          ? 'گام ۱: روی دکمه «باز کردن OpenAI API» بزن و وارد اکانت OpenAI خودت شو.\nگام ۲: روی «Create new secret key» کلیک کن و یک نام برایش بگذار.\nگام ۳: کلید ساخته‌شده (شروع با sk-...) را کپی کن و در کادر زیر پیست کن.\nگام ۴: روی «ذخیره تنظیمات» بزن تا پنی به ChatGPT متصل شود.'
                          : 'Step 1: Open OpenAI API Keys below and sign in.\nStep 2: Click "Create new secret key".\nStep 3: Copy the sk-... key, paste it below, and tap Save.'}
                      </Text>
                    )}

                    <TouchableOpacity
                      onPress={() =>
                        void Linking.openURL(
                          providerDraft === 'gemini'
                            ? 'https://aistudio.google.com/apikey'
                            : providerDraft === 'openrouter'
                            ? 'https://openrouter.ai/keys'
                            : 'https://platform.openai.com/api-keys'
                        )
                      }
                      style={[styles.guideLinkBtn, { backgroundColor: theme.surface, borderColor: theme.info, flexDirection: isRTL ? 'row-reverse' : 'row' }]}
                    >
                      <Ionicons name="open-outline" size={14} color={theme.info} />
                      <Text style={{ color: theme.info, fontSize: 11.5, fontWeight: '900' }}>
                        {lang === 'fa'
                          ? providerDraft === 'gemini'
                            ? 'باز کردن Google AI Studio (دریافت کلید رایگان)'
                            : providerDraft === 'openrouter'
                            ? 'باز کردن OpenRouter (صفحه ساخت کلید)'
                            : 'باز کردن OpenAI API (صفحه ساخت کلید)'
                          : 'Open Provider API Keys Page'}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={[styles.fieldLabel, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
                    {lang === 'fa' ? 'سرویس‌دهنده هوش مصنوعی' : 'AI Provider'}
                  </Text>
                  <View style={[styles.modeRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {(['gemini', 'openai', 'openrouter'] as AiProviderId[]).map((prov) => {
                      const active = providerDraft === prov;
                      return (
                        <TouchableOpacity
                          key={prov}
                          onPress={() => { setProviderDraft(prov); setModelDraft(''); setProbeResults({}); }}
                          style={[
                            styles.modeBtn,
                            {
                              backgroundColor: active ? theme.accentSoft : theme.surfaceElevated,
                              borderColor: active ? theme.accent : theme.border,
                            },
                          ]}
                        >
                          <Text style={{ color: active ? theme.accent : theme.textSecondary, fontSize: 12, fontWeight: '800' }}>
                            {prov === 'gemini' ? 'Google Gemini' : prov === 'openai' ? 'OpenAI' : 'OpenRouter'}
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>

                  <Text style={[styles.fieldLabel, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left' }]}>
                    {lang === 'fa' ? 'کلید API شخصی (محرمانه روی دستگاه)' : 'Personal API Key (Local Only)'}
                  </Text>
                  <TextInput
                    value={keyDraft}
                    onChangeText={setKeyDraft}
                    secureTextEntry
                    placeholder="AIza... / sk-..."
                    placeholderTextColor={theme.textMuted}
                    style={[styles.cfgInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text }]}
                  />

                  <View
                    style={{
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <Text style={[styles.fieldLabel, { color: theme.textSecondary, textAlign: isRTL ? 'right' : 'left', marginTop: 0 }]}>
                      {lang === 'fa' ? 'نام مدل (اختیاری — خالی = پیش‌فرض سریع)' : 'Model Override (Optional)'}
                    </Text>
                    <TouchableOpacity
                      onPress={() => void handleProbeModels()}
                      disabled={probingModels || !keyDraft.trim()}
                      style={{
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                        alignItems: 'center',
                        gap: 4,
                        paddingHorizontal: 10,
                        paddingVertical: 4,
                        borderRadius: 999,
                        borderWidth: 1,
                        borderColor: theme.info,
                        backgroundColor: theme.infoSoft,
                        opacity: !keyDraft.trim() ? 0.45 : 1,
                      }}
                    >
                      {probingModels ? (
                        <ActivityIndicator size="small" color={theme.info} />
                      ) : (
                        <Ionicons name="flash-outline" size={12} color={theme.info} />
                      )}
                      <Text rawTone style={{ color: theme.info, fontSize: 10.5, fontWeight: '900' }}>
                        {lang === 'fa'
                          ? probingModels
                            ? 'در حال تست...'
                            : 'تست سرعت مدل‌ها'
                          : probingModels
                          ? 'Testing...'
                          : 'Speed Test'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <TextInput
                    value={modelDraft}
                    onChangeText={setModelDraft}
                    placeholder={PROVIDER_MODEL_PRESETS[providerDraft][0].id}
                    placeholderTextColor={theme.textMuted}
                    style={[styles.cfgInput, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, color: theme.text }]}
                  />
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 }}>
                    {PROVIDER_MODEL_PRESETS[providerDraft].map((preset) => {
                      const activeId = modelDraft.trim() || PROVIDER_MODEL_PRESETS[providerDraft][0].id;
                      const chosen = activeId === preset.id;
                      const tag = lang === 'fa' ? preset.tagFa : preset.tagEn;
                      const probe = probeResults[preset.id];
                      return (
                        <TouchableOpacity
                          key={preset.id}
                          onPress={() => setModelDraft(preset.id)}
                          style={{
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                            alignItems: 'center',
                            gap: 5,
                            paddingHorizontal: 10,
                            paddingVertical: 5,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: chosen
                              ? theme.primary
                              : probe
                              ? probe.ok
                                ? theme.success
                                : `${theme.danger}66`
                              : theme.border,
                            backgroundColor: chosen
                              ? theme.primarySoft
                              : probe
                              ? probe.ok
                                ? theme.successSoft
                                : theme.dangerSoft
                              : theme.surfaceElevated,
                          }}
                        >
                          <Text rawTone style={{ color: chosen ? theme.primary : theme.textSecondary, fontSize: 11, fontWeight: '800' }}>
                            {preset.id}
                          </Text>
                          {probe ? (
                            <Text
                              rawTone
                              style={{
                                color: probe.ok ? theme.success : theme.danger,
                                fontSize: 9.5,
                                fontWeight: '900',
                              }}
                            >
                              {probe.ok
                                ? `✓ ${(probe.latencyMs / 1000).toFixed(1)}s`
                                : probe.reason === 'busy'
                                ? lang === 'fa'
                                  ? 'شلوغ'
                                  : 'Busy'
                                : lang === 'fa'
                                ? 'خطا'
                                : 'Err'}
                            </Text>
                          ) : tag ? (
                            <Text
                              rawTone
                              style={{
                                color: chosen ? theme.primary : theme.textMuted,
                                fontSize: 9.5,
                                fontWeight: '700',
                              }}
                            >
                              • {tag}
                            </Text>
                          ) : null}
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              ) : (
                <View style={[styles.guideCard, { backgroundColor: theme.primarySoft, borderColor: `${theme.primary}55` }]}>
                  <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
                    <Ionicons name="sparkles-outline" size={16} color={theme.primary} />
                    <Text style={{ color: theme.primary, fontSize: 12.5, fontWeight: '900' }}>
                      {lang === 'fa' ? 'حالت رایگان روزانه (۱۰ پیام در روز)' : 'Free Daily Mode (10 messages/day)'}
                    </Text>
                  </View>
                  <Text style={{ color: theme.textSecondary, fontSize: 12, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                    {lang === 'fa'
                      ? `سهمیه رایگان امروز تو: ${localizeDigits(quota.remaining, 'fa')} از ${localizeDigits(quota.limit, 'fa')} پیام باقی‌مانده است و هر شب ساعت ۱۲ به‌صورت خودکار تجدید می‌شود.\nاگر می‌خواهی بدون محدودیت روزانه و با سرعت کامل از هوش مصنوعی استفاده کنی، کافی است تب «کلید شخصی (نامحدود)» را بزنی و در ۱ دقیقه کلید رایگان Gemini خودت را وصل کنی.`
                      : `You have ${quota.remaining} of ${quota.limit} free messages left today (resets daily). For unlimited AI replies, switch to the "Personal Key" tab and connect your free Gemini key in 1 minute.`}
                  </Text>
                  <TouchableOpacity
                    onPress={() => setModeDraft('byok')}
                    style={[styles.guideLinkBtn, { backgroundColor: theme.primary, borderColor: theme.primary, flexDirection: isRTL ? 'row-reverse' : 'row', marginTop: 6 }]}
                  >
                    <Ionicons name="key-outline" size={14} color="#FFFFFF" />
                    <Text style={{ color: '#FFFFFF', fontSize: 11.5, fontWeight: '900' }}>
                      {lang === 'fa' ? 'اتصال سریع با کلید شخصی (نامحدود)' : 'Switch to Personal Key (Unlimited)'}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <TouchableOpacity onPress={handleSaveConfig} style={[styles.saveCfgBtn, { backgroundColor: theme.primary }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '900', fontSize: 13.5 }}>
                  {lang === 'fa' ? 'ذخیره تنظیمات و بازگشت به چت' : 'Save & Back to Chat'}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          ) : (
            /* Chat Body */
            <>
              <ScrollView
                ref={scrollRef}
                contentContainerStyle={styles.chatScroll}
                showsVerticalScrollIndicator={false}
              >
                {/* 1-Tap Setup Banner when Cloud AI is not configured yet */}
                {!isCloudConnected ? (
                  <TouchableOpacity
                    onPress={() => {
                      setModeDraft('byok');
                      setProviderDraft('gemini');
                      setKeyDraft(state.aiConfig.userApiKey);
                      setModelDraft(state.aiConfig.model);
                      setProxyDraft(state.aiConfig.proxyUrl);
                      setConfigOpen(true);
                    }}
                    activeOpacity={0.85}
                    style={[
                      styles.setupBanner,
                      {
                        backgroundColor: theme.warningSoft,
                        borderColor: theme.warning,
                        flexDirection: isRTL ? 'row-reverse' : 'row',
                      },
                    ]}
                  >
                    <Ionicons name="key-outline" size={18} color={theme.warning} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontSize: 12, fontWeight: '900', textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa' ? 'پنی الان در حالت آفلاین است — فعال‌سازی رایگان در ۱ دقیقه!' : 'Pni is in Offline Mode — Activate Free AI in 1 min!'}
                      </Text>
                      <Text style={{ color: theme.textSecondary, fontSize: 11, marginTop: 2, textAlign: isRTL ? 'right' : 'left' }}>
                        {lang === 'fa' ? 'اینجا بزن تا آموزش مرحله‌به‌مرحله گرفتن کلید رایگان Gemini باز شود.' : 'Tap here for step-by-step free Gemini API key setup.'}
                      </Text>
                    </View>
                    <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={16} color={theme.warning} />
                  </TouchableOpacity>
                ) : null}

                {/* Quick Context Toggle */}
                <TouchableOpacity
                  onPress={() => setIncludeContext((v) => !v)}
                  style={[
                    styles.contextPill,
                    {
                      backgroundColor: includeContext ? theme.infoSoft : theme.surfaceElevated,
                      borderColor: includeContext ? theme.info : theme.border,
                      flexDirection: isRTL ? 'row-reverse' : 'row',
                    },
                  ]}
                >
                  <Ionicons name={includeContext ? 'sparkles' : 'sparkles-outline'} size={14} color={includeContext ? theme.info : theme.textMuted} />
                  <Text style={{ color: includeContext ? theme.info : theme.textMuted, fontSize: 11.5, fontWeight: '800' }}>
                    {lang === 'fa'
                      ? includeContext
                        ? 'پنی به برنامه امروز و آخرین جزوه‌ات دسترسی دارد'
                        : 'چت آزاد (بدون ارسال اطلاعات پلنر)'
                      : includeContext
                      ? 'Context ON (Today’s tasks & latest note)'
                      : 'Free chat (No planner context shared)'}
                  </Text>
                </TouchableOpacity>

                {/* Messages */}
                {messages.map((m) => {
                  const isUser = m.role === 'user';
                  const isCopied = copiedMsgId === m.id;
                  const canRetry = !loading && (isUser || Boolean(m.retryPrompt));
                  const alignStyle: 'flex-start' | 'flex-end' = isUser
                    ? isRTL
                      ? 'flex-start'
                      : 'flex-end'
                    : isRTL
                    ? 'flex-end'
                    : 'flex-start';

                  return (
                    <View key={m.id} style={{ alignSelf: alignStyle, maxWidth: '88%', gap: 4 }}>
                      <View
                        style={[
                          styles.msgBubble,
                          {
                            maxWidth: '100%',
                            backgroundColor: isUser
                              ? theme.primary
                              : m.isError
                              ? theme.dangerSoft
                              : theme.surfaceElevated,
                            borderColor: isUser
                              ? theme.primary
                              : m.isError
                              ? `${theme.danger}66`
                              : theme.border,
                          },
                        ]}
                      >
                        <Text
                          selectable
                          rawTone={!isUser && m.id !== 'welcome'}
                          style={{
                            color: isUser ? '#FFFFFF' : theme.text,
                            fontSize: 13,
                            lineHeight: 21,
                            textAlign: isRTL ? 'right' : 'left',
                          }}
                        >
                          {isUser ? m.text : renderInlineBoldText(m.text)}
                        </Text>
                      </View>

                      {/* Action bar: Copy + Resend / Retry */}
                      <View
                        style={{
                          flexDirection: isRTL ? 'row-reverse' : 'row',
                          alignItems: 'center',
                          justifyContent: alignStyle,
                          gap: 6,
                          paddingHorizontal: 4,
                        }}
                      >
                        <TouchableOpacity
                          onPress={() => void handleCopyMessage(m.id, m.text)}
                          style={{
                            flexDirection: isRTL ? 'row-reverse' : 'row',
                            alignItems: 'center',
                            gap: 4,
                            paddingHorizontal: 8,
                            paddingVertical: 4,
                            borderRadius: 999,
                            borderWidth: 1,
                            borderColor: isCopied ? theme.success : theme.border,
                            backgroundColor: isCopied ? theme.successSoft : theme.surfaceElevated,
                          }}
                        >
                          <Ionicons
                            name={isCopied ? 'checkmark' : 'copy-outline'}
                            size={12}
                            color={isCopied ? theme.success : theme.textMuted}
                          />
                          <Text
                            rawTone
                            style={{
                              color: isCopied ? theme.success : theme.textMuted,
                              fontSize: 10.5,
                              fontWeight: '800',
                            }}
                          >
                            {lang === 'fa' ? (isCopied ? 'کپی شد' : 'کپی') : isCopied ? 'Copied' : 'Copy'}
                          </Text>
                        </TouchableOpacity>

                        {canRetry ? (
                          <TouchableOpacity
                            onPress={() =>
                              void handleSend(
                                isUser ? m.text : m.retryPrompt,
                                !isUser && m.isError ? m.id : undefined
                              )
                            }
                            style={{
                              flexDirection: isRTL ? 'row-reverse' : 'row',
                              alignItems: 'center',
                              gap: 4,
                              paddingHorizontal: 8,
                              paddingVertical: 4,
                              borderRadius: 999,
                              borderWidth: 1,
                              borderColor: m.isError ? theme.primary : theme.border,
                              backgroundColor: m.isError ? theme.primarySoft : theme.surfaceElevated,
                            }}
                          >
                            <Ionicons
                              name="refresh-outline"
                              size={12}
                              color={m.isError ? theme.primary : theme.textMuted}
                            />
                            <Text
                              rawTone
                              style={{
                                color: m.isError ? theme.primary : theme.textMuted,
                                fontSize: 10.5,
                                fontWeight: '800',
                              }}
                            >
                              {lang === 'fa'
                                ? isUser
                                  ? 'ارسال مجدد'
                                  : 'تلاش دوباره'
                                : isUser
                                ? 'Resend'
                                : 'Retry'}
                            </Text>
                          </TouchableOpacity>
                        ) : null}
                      </View>
                    </View>
                  );
                })}

                {loading ? (
                  <View style={[styles.loadingRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    <ActivityIndicator size="small" color={theme.primary} />
                    <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
                      {lang === 'fa' ? 'پنی در حال فکر کردنه...' : 'Pni is thinking...'}
                    </Text>
                  </View>
                ) : null}

                {/* Quick Study Prompt Chips */}
                {messages.length <= 2 ? (
                  <View style={[styles.quickChipsWrap, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
                    {quickPrompts.map((qp) => (
                      <TouchableOpacity
                        key={qp}
                        onPress={() => void handleSend(qp)}
                        style={[styles.quickChip, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
                      >
                        <Text style={{ color: theme.textSecondary, fontSize: 11.5, fontWeight: '700' }}>{qp}</Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                ) : null}
              </ScrollView>

              {/* Composer */}
              <View
                style={[
                  styles.composerBar,
                  {
                    borderTopColor: theme.border,
                    backgroundColor: theme.surface,
                    flexDirection: isRTL ? 'row-reverse' : 'row',
                  },
                ]}
              >
                <TextInput
                  value={input}
                  onChangeText={setInput}
                  onSubmitEditing={() => void handleSend()}
                  placeholder={lang === 'fa' ? 'سوالت رو از پنی بپرس...' : 'Ask Pni anything...'}
                  placeholderTextColor={theme.textMuted}
                  style={[
                    styles.chatInput,
                    {
                      backgroundColor: theme.surfaceElevated,
                      borderColor: theme.border,
                      color: theme.text,
                      textAlign: isRTL ? 'right' : 'left',
                    },
                  ]}
                />
                <TouchableOpacity
                  onPress={() => void handleSend()}
                  disabled={loading || !input.trim()}
                  style={[
                    styles.sendBtn,
                    { backgroundColor: input.trim() && !loading ? theme.primary : theme.surfaceMuted },
                  ]}
                >
                  <Ionicons
                    name={isRTL ? 'arrow-back' : 'arrow-forward'}
                    size={18}
                    color={input.trim() && !loading ? '#FFFFFF' : theme.textMuted}
                  />
                </TouchableOpacity>
              </View>
            </>
          )}
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(6, 10, 18, 0.76)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  dialog: {
    width: '100%',
    borderRadius: 26,
    borderWidth: 1,
    overflow: 'hidden',
  },
  header: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerLeft: { alignItems: 'center', gap: 10, flex: 1 },
  iconPill: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chatScroll: { padding: 14, gap: 10 },
  setupBanner: {
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 15,
    borderWidth: 1,
    marginBottom: 4,
  },
  contextPill: {
    alignSelf: 'center',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 4,
  },
  msgBubble: {
    maxWidth: '86%',
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
  },
  loadingRow: { alignItems: 'center', gap: 8, paddingVertical: 6 },
  quickChipsWrap: { flexWrap: 'wrap', gap: 7, marginTop: 6 },
  quickChip: {
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 13,
    borderWidth: 1,
  },
  composerBar: {
    borderTopWidth: 1,
    padding: 12,
    gap: 8,
    alignItems: 'center',
  },
  chatInput: {
    flex: 1,
    borderRadius: 15,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 10,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  configBody: { padding: 18, gap: 10 },
  modeRow: { gap: 8 },
  modeBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 13,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  guideCard: {
    borderRadius: 15,
    borderWidth: 1,
    padding: 12,
    gap: 6,
  },
  guideLinkBtn: {
    marginTop: 4,
    alignSelf: 'flex-start',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  fieldLabel: { fontSize: 12, fontWeight: '800', marginTop: 4 },
  cfgInput: {
    borderRadius: 13,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
  },
  saveCfgBtn: {
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: 14,
    alignItems: 'center',
  },
});
