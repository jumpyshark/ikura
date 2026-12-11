import { Platform } from 'react-native';
import { extractStructuredTextFromImage, isSupported, TextRecognitionScript, RecognitionLevel } from '@zhanziyang/expo-text-extractor';
import { parseDocument } from './payments';
import { loadMerchantRules } from './database';
import { fillMissingDate } from './expenseHelpers';

export async function extractExpense(imageUri: string) {
  if (Platform.OS === 'web') throw new Error('画像の読み取りはスマートフォン版で利用できます。');
  if (!isSupported) throw new Error('この端末ではOCRを利用できません。');
  const lines = await extractStructuredTextFromImage(imageUri, { script: TextRecognitionScript.JAPANESE, languages: ['ja-JP', 'en-US'], recognitionLevel: RecognitionLevel.ACCURATE, minimumTextHeight: 0.005, usesLanguageCorrection: true });
  if (!lines.some(line => line.text.trim())) throw new Error('文字を読み取れませんでした。明るい場所で画像を近づけ、もう一度撮影してください。');
  return parseDocument(lines, await loadMerchantRules()).map((candidate) => ({ ...candidate, draft: fillMissingDate(candidate.draft) }));
}
