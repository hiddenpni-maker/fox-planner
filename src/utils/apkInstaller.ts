import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as IntentLauncher from 'expo-intent-launcher';
import { RELEASE_CONFIG } from '../config/releaseConfig';
import { isSafeHttpsUrl, isStaleCachedApkFile } from './updater';

export interface ApkInstallResult {
  status: 'launched' | 'unsupported' | 'error';
  message?: string;
}

/** Removes cached APKs from previously installed or outdated Fox Planner updates. */
export async function cleanupStaleCachedApks(currentVersion: string = RELEASE_CONFIG.appVersion): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir) return;
    const entries = await FileSystem.readDirectoryAsync(cacheDir);
    for (const entry of entries) {
      if (isStaleCachedApkFile(entry, currentVersion)) {
        await FileSystem.deleteAsync(`${cacheDir}${entry}`, { idempotent: true }).catch(() => {});
      }
    }
  } catch {
    // Best-effort cleanup
  }
}

/**
 * Downloads a verified HTTPS APK directly inside Fox Planner on Android with live progress
 * and launches the native Android Package Installer without leaving the app to a browser.
 */
export async function downloadAndInstallApk(
  apkUrl: string,
  version: string,
  onProgress?: (percent: number) => void
): Promise<ApkInstallResult> {
  if (Platform.OS !== 'android') {
    return { status: 'unsupported' };
  }
  if (!isSafeHttpsUrl(apkUrl)) {
    return { status: 'error', message: 'Invalid download URL' };
  }

  try {
    const cacheDir = FileSystem.cacheDirectory;
    if (!cacheDir) {
      return { status: 'error', message: 'Cache directory unavailable' };
    }

    await cleanupStaleCachedApks(RELEASE_CONFIG.appVersion);

    const safeVer = version.replace(/[^0-9A-Za-z._-]/g, '_');
    const targetUri = `${cacheDir}fox-planner-${safeVer}.apk`;

    // Remove stale partial APK if any
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => {});

    onProgress?.(1);
    const resumable = FileSystem.createDownloadResumable(
      apkUrl,
      targetUri,
      {},
      (progress) => {
        if (progress.totalBytesExpectedToWrite > 0) {
          const pct = Math.min(
            99,
            Math.max(1, Math.round((progress.totalBytesWritten / progress.totalBytesExpectedToWrite) * 100))
          );
          onProgress?.(pct);
        }
      }
    );

    const downloaded = await resumable.downloadAsync();
    if (!downloaded || downloaded.status < 200 || downloaded.status >= 300) {
      return { status: 'error', message: `Download HTTP ${downloaded?.status ?? 'error'}` };
    }

    onProgress?.(100);
    const contentUri = await FileSystem.getContentUriAsync(downloaded.uri);

    // FLAG_GRANT_READ_URI_PERMISSION (1) | FLAG_ACTIVITY_NEW_TASK (268435456)
    await IntentLauncher.startActivityAsync('android.intent.action.VIEW', {
      data: contentUri,
      flags: 1 | 268435456,
      type: 'application/vnd.android.package-archive',
    });

    return { status: 'launched' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Install failed';
    return { status: 'error', message: msg };
  }
}
