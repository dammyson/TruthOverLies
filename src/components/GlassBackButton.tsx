import React from 'react';
import {Platform, Pressable, StyleSheet} from 'react-native';
import Svg, {Path} from 'react-native-svg';

import {useTheme} from '../context/ThemeContext';

type Props = {
  onPress: () => void;
  /** The button sits on a photo, so it needs its own background on Android. */
  overPhoto?: boolean;
};

function GlassBackButton({onPress, overPhoto = false}: Props) {
  const {colors} = useTheme();
  const darkCircle = overPhoto && Platform.OS === 'android';

  return (
    <Pressable
      accessibilityLabel="Go back"
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.button,
        darkCircle && styles.darkCircle,
      ]}>
      <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
        <Path
          d="M15 18l-6-6 6-6"
          stroke={darkCircle ? '#FFFDF5' : colors.primaryDark}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  darkCircle: {backgroundColor: 'rgba(0,0,0,0.4)'},
});

export default GlassBackButton;
