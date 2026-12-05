import {launchImageLibrary} from 'react-native-image-picker';

/** Opens the photo library and returns a local image URI for share backgrounds. */
export async function pickShareCustomPhoto(): Promise<string | null> {
  const result = await launchImageLibrary({
    mediaType: 'photo',
    selectionLimit: 1,
    quality: 1,
  });

  if (result.didCancel || result.errorCode === 'permission') {
    return null;
  }

  if (result.errorCode) {
    return null;
  }

  return result.assets?.[0]?.uri ?? null;
}
