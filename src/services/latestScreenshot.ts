import { Dimensions, Platform } from 'react-native';
import { Asset, AssetField, MediaSubtype, MediaType, Query, requestPermissionsAsync } from 'expo-media-library';
import { guessImageSource } from './expenseHelpers';

export type LatestScreenshot = { uri: string; fileName?: string | null; width?: number | null; height?: number | null; createdAt: number | null };
export type LatestScreenshotResult = { status: 'found'; shot: LatestScreenshot } | { status: 'denied' } | { status: 'none' } | { status: 'unsupported' };

/**
 * Finds the newest screenshot in the photo library (looks at the 30 newest images).
 * iOS marks screenshots with a media subtype; on Android (and as a fallback) the file name
 * ("Screenshot_…") or screen proportions decide, using the same rule as the gallery import.
 */
export async function findLatestScreenshot(): Promise<LatestScreenshotResult> {
  if (Platform.OS === 'web') return { status: 'unsupported' };
  const permission = await requestPermissionsAsync(false, ['photo']);
  if (!permission.granted) return { status: 'denied' };

  const newest = await new Query()
    .eq(AssetField.MEDIA_TYPE, MediaType.IMAGE)
    .orderBy({ key: AssetField.CREATION_TIME, ascending: false })
    .limit(30)
    .exeForMetadata();
  const screen = Dimensions.get('screen');

  for (const meta of newest) {
    const asset = new Asset(meta.id);
    let screenshot = false;
    if (Platform.OS === 'ios') {
      try { screenshot = (await asset.getMediaSubtypes()).includes(MediaSubtype.SCREENSHOT); } catch { /* fall back to the file check below */ }
    }
    if (!screenshot && meta.width && meta.height) {
      screenshot = guessImageSource({ uri: '', fileName: meta.filename, width: meta.width, height: meta.height }, screen) === 'screenshot';
    }
    if (screenshot) {
      return { status: 'found', shot: { uri: await asset.getUri(), fileName: meta.filename, width: meta.width, height: meta.height, createdAt: meta.creationTime } };
    }
  }
  return { status: 'none' };
}
