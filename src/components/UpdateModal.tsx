import React, { useState } from 'react';
import { ActivityIndicator, Linking, Modal, Platform, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { Text } from './FoxText';
import { Ionicons } from '@expo/vector-icons';
import { FoxMascot } from './FoxMascot';
import { localizeDigits } from '../i18n/translations';
import { useFoxStore } from '../store/FoxStoreContext';
import { downloadAndInstallApk } from '../utils/apkInstaller';
import { isSafeHttpsUrl, type UpdateManifest } from '../utils/updater';

interface UpdateModalProps {
  visible: boolean;
  manifest: UpdateManifest | null;
  currentVersion: string;
  onClose: () => void;
}

export function UpdateModal({ visible, manifest, currentVersion, onClose }: UpdateModalProps) {
  const { theme, strings, state, isRTL } = useFoxStore();
  const lang = state.language;
  const [downloading, setDownloading] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusText, setStatusText] = useState('');
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);

  if (!manifest) return null;

  const openUrl = (url?: string) => {
    if (!url || !isSafeHttpsUrl(url)) return;
    void Linking.openURL(url).catch(() => {});
  };

  const handleInstallApk = async (url?: string) => {
    if (!url || !isSafeHttpsUrl(url) || downloading) return;

    // On Web / iOS, open the download link directly
    if (Platform.OS !== 'android') {
      openUrl(url);
      return;
    }

    setDownloading(true);
    setProgressPct(1);
    setFallbackUrl(null);
    setStatusText(lang === 'fa' ? 'در حال دانلود آپدیت داخل برنامه...' : 'Downloading update inside app...');

    const res = await downloadAndInstallApk(url, manifest.version, (pct) => {
      setProgressPct(pct);
      if (pct >= 100) {
        setStatusText(
          lang === 'fa'
            ? 'دانلود کامل شد! در حال باز کردن پنجره نصب اندروید...'
            : 'Download complete! Opening Android installer...'
        );
      }
    });

    setDownloading(false);
    if (res.status === 'launched') {
      setStatusText(
        lang === 'fa'
          ? 'پنجره نصب باز شد؛ اگر اندروید اجازه «نصب از منابع ناشناس» خواست، تأیید کن.'
          : 'Installer opened. Allow "Install unknown apps" if Android prompts.'
      );
      return;
    }

    setFallbackUrl(url);
    setStatusText(
      lang === 'fa'
        ? 'نصب مستقیم انجام نشد؛ می‌توانی با دکمه زیر از مرورگر دانلود کنی.'
        : 'Direct install failed; you can download via browser below.'
    );
  };

  const notes = lang === 'fa' ? manifest.notesFa || manifest.notesEn : manifest.notesEn || manifest.notesFa;
  const isAndroid = Platform.OS === 'android';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={downloading ? undefined : onClose}>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={styles.topCenter}>
            <FoxMascot mood="celebrate" size={74} theme={theme} />
            <Text style={[styles.title, { color: theme.text }]}>{strings.updates.modalTitle}</Text>
            <View style={[styles.versionBadge, { backgroundColor: theme.primarySoft }]}>
              <Text style={{ color: theme.primary, fontWeight: '800', fontSize: 13 }}>
                v{localizeDigits(currentVersion, lang)} ➔ v{localizeDigits(manifest.version, lang)}
              </Text>
            </View>
          </View>

          {notes ? (
            <ScrollView
              style={[styles.notesBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}
            >
              <Text style={{ color: theme.textSecondary, fontSize: 13, lineHeight: 20, textAlign: isRTL ? 'right' : 'left' }}>
                {notes}
              </Text>
            </ScrollView>
          ) : null}

          {/* In-app download progress bar on Android */}
          {downloading || statusText ? (
            <View
              style={[
                styles.progressCard,
                { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
              ]}
            >
              <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <Text rawTone style={{ color: theme.text, fontSize: 12, fontWeight: '800', flex: 1, textAlign: isRTL ? 'right' : 'left' }}>
                  {statusText}
                </Text>
                {downloading ? (
                  <Text rawTone style={{ color: theme.primary, fontSize: 12.5, fontWeight: '900' }}>
                    {localizeDigits(progressPct, lang)}٪
                  </Text>
                ) : null}
              </View>
              {downloading ? (
                <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
                  <View
                    style={[
                      styles.progressFill,
                      { backgroundColor: theme.primary, width: `${Math.min(100, Math.max(3, progressPct))}%` },
                    ]}
                  />
                </View>
              ) : null}
              {fallbackUrl ? (
                <TouchableOpacity
                  onPress={() => openUrl(fallbackUrl)}
                  style={{ marginTop: 8, alignSelf: isRTL ? 'flex-end' : 'flex-start' }}
                >
                  <Text rawTone style={{ color: theme.primary, fontSize: 12, fontWeight: '800', textDecorationLine: 'underline' }}>
                    {lang === 'fa' ? 'دانلود از طریق مرورگر ↗' : 'Download via Browser ↗'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>
          ) : null}

          <View style={{ gap: 8, marginTop: 12 }}>
            {manifest.apkUrls.universal ? (
              <TouchableOpacity
                onPress={() => void handleInstallApk(manifest.apkUrls.universal)}
                disabled={downloading}
                style={[styles.dlBtn, { backgroundColor: theme.primary, opacity: downloading ? 0.65 : 1 }]}
              >
                {downloading ? (
                  <ActivityIndicator size="small" color="#FFFFFF" />
                ) : (
                  <Ionicons name="cloud-download-outline" size={18} color="#FFFFFF" />
                )}
                <Text rawTone style={styles.dlBtnText}>
                  {isAndroid
                    ? lang === 'fa'
                      ? downloading
                        ? `در حال دانلود (${localizeDigits(progressPct, 'fa')}٪)...`
                        : 'دانلود و نصب مستقیم داخل برنامه'
                      : downloading
                      ? `Downloading (${progressPct}%)...`
                      : 'Download & Install In-App'
                    : strings.updates.downloadUniversal}
                </Text>
              </TouchableOpacity>
            ) : null}

            <View style={{ flexDirection: 'row', gap: 8 }}>
              {manifest.apkUrls.arm64 ? (
                <TouchableOpacity
                  onPress={() => void handleInstallApk(manifest.apkUrls.arm64)}
                  disabled={downloading}
                  style={[styles.subDlBtn, { backgroundColor: theme.infoSoft, borderColor: theme.info, opacity: downloading ? 0.55 : 1 }]}
                >
                  <Text rawTone style={{ color: theme.info, fontWeight: '800', fontSize: 12 }}>
                    {isAndroid ? 'نصب ARM64 (جدید)' : 'ARM64 (جدید)'}
                  </Text>
                </TouchableOpacity>
              ) : null}
              {manifest.apkUrls.armv7 ? (
                <TouchableOpacity
                  onPress={() => void handleInstallApk(manifest.apkUrls.armv7)}
                  disabled={downloading}
                  style={[styles.subDlBtn, { backgroundColor: theme.successSoft, borderColor: theme.success, opacity: downloading ? 0.55 : 1 }]}
                >
                  <Text rawTone style={{ color: theme.success, fontWeight: '800', fontSize: 12 }}>
                    {isAndroid ? 'نصب ARMv7 (قدیمی)' : 'ARMv7 (قدیمی)'}
                  </Text>
                </TouchableOpacity>
              ) : null}
            </View>

            <TouchableOpacity
              onPress={() => openUrl(manifest.downloadPageUrl)}
              disabled={downloading}
              style={[styles.releaseBtn, { backgroundColor: theme.surfaceElevated, borderColor: theme.border, opacity: downloading ? 0.55 : 1 }]}
            >
              <Ionicons name="logo-github" size={17} color={theme.text} />
              <Text style={{ color: theme.text, fontWeight: '700', fontSize: 13 }}>
                {strings.updates.openGitHubRelease}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity onPress={onClose} disabled={downloading} style={styles.laterBtn}>
              <Text style={{ color: theme.textMuted, fontWeight: '700', fontSize: 13 }}>
                {strings.updates.later}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 18,
  },
  card: {
    width: '100%',
    maxWidth: 500,
    borderRadius: 22,
    borderWidth: 1,
    padding: 18,
  },
  topCenter: { alignItems: 'center', gap: 8 },
  title: { fontSize: 18, fontWeight: '900', textAlign: 'center' },
  versionBadge: { paddingHorizontal: 12, paddingVertical: 5, borderRadius: 14 },
  notesBox: {
    marginTop: 12,
    maxHeight: 140,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
  },
  progressCard: {
    marginTop: 10,
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    gap: 8,
  },
  progressTrack: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 14,
  },
  dlBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  subDlBtn: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  releaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
  },
  laterBtn: { alignItems: 'center', paddingVertical: 8 },
});
