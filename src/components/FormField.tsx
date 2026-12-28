import React, {Ref, useMemo, useState} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import Svg, {Circle, Path, Rect} from 'react-native-svg';

import {useTheme} from '../context/ThemeContext';
import {typography} from '../theme/typography';
import {radius, spacing} from '../theme/spacing';

export type FormFieldIcon = 'mail' | 'lock' | 'user';

type FormFieldProps = {
  label: string;
  icon?: FormFieldIcon;
  /** Small text under the field. Use tone to colour it. */
  hint?: string;
  hintTone?: 'muted' | 'error' | 'success';
  ref?: Ref<TextInput>;
} & Pick<
  TextInputProps,
  | 'autoCapitalize'
  | 'autoComplete'
  | 'autoCorrect'
  | 'keyboardType'
  | 'onChangeText'
  | 'onSubmitEditing'
  | 'placeholder'
  | 'returnKeyType'
  | 'secureTextEntry'
  | 'submitBehavior'
  | 'textContentType'
  | 'value'
>;

function FieldIcon({name, color}: {name: FormFieldIcon; color: string}) {
  const stroke = {
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      {name === 'mail' && (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2.5} {...stroke} />
          <Path d="M4 7l8 6 8-6" {...stroke} />
        </>
      )}
      {name === 'lock' && (
        <>
          <Rect x={4.5} y={10.5} width={15} height={10} rx={2.5} {...stroke} />
          <Path d="M8 10.5V7.5a4 4 0 0 1 8 0v3" {...stroke} />
        </>
      )}
      {name === 'user' && (
        <>
          <Circle cx={12} cy={8} r={4} {...stroke} />
          <Path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" {...stroke} />
        </>
      )}
    </Svg>
  );
}

function EyeIcon({open, color}: {open: boolean; color: string}) {
  const stroke = {
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };
  return (
    <Svg width={20} height={20} viewBox="0 0 24 24">
      <Path
        d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"
        {...stroke}
      />
      <Circle cx={12} cy={12} r={3} {...stroke} />
      {!open && <Path d="M4 4l16 16" {...stroke} />}
    </Svg>
  );
}

function FormField({
  label,
  icon,
  hint,
  hintTone = 'muted',
  secureTextEntry,
  ref,
  ...inputProps
}: FormFieldProps) {
  const {colors} = useTheme();
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const isPassword = Boolean(secureTextEntry);

  const styles = useMemo(
    () =>
      StyleSheet.create({
        fieldGroup: {marginBottom: spacing.md - 2},
        fieldLabel: {
          ...typography.footnote,
          fontWeight: '700',
          color: colors.primaryDark,
          marginBottom: spacing.xs + 2,
        },
        inputRow: {
          flexDirection: 'row',
          alignItems: 'center',
          height: 52,
          borderRadius: radius.md,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceSoft,
          paddingLeft: spacing.md - 2,
        },
        inputRowFocused: {
          borderColor: colors.primary,
          borderWidth: 1.5,
          backgroundColor: colors.surfaceStrong,
        },
        inputRowError: {borderColor: colors.errorText},
        leadingIcon: {marginRight: spacing.sm + 2},
        input: {
          flex: 1,
          height: '100%',
          paddingRight: spacing.md,
          ...typography.body,
          color: colors.text,
        },
        inputWithToggle: {paddingRight: 0},
        toggle: {
          height: '100%',
          paddingHorizontal: spacing.md - 2,
          alignItems: 'center',
          justifyContent: 'center',
        },
        hint: {
          ...typography.caption1,
          marginTop: spacing.xs + 2,
          color: colors.muted,
        },
        hintError: {color: colors.errorText},
        hintSuccess: {color: colors.successText},
      }),
    [colors],
  );

  const iconColor = focused ? colors.primary : colors.placeholder;

  return (
    <View style={styles.fieldGroup}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <View
        style={[
          styles.inputRow,
          hintTone === 'error' && hint ? styles.inputRowError : null,
          focused ? styles.inputRowFocused : null,
        ]}>
        {icon ? (
          <View style={styles.leadingIcon}>
            <FieldIcon name={icon} color={iconColor} />
          </View>
        ) : null}
        <TextInput
          ref={ref}
          accessibilityLabel={label}
          onBlur={() => setFocused(false)}
          onFocus={() => setFocused(true)}
          placeholderTextColor={colors.placeholder}
          secureTextEntry={isPassword && !revealed}
          style={[styles.input, isPassword ? styles.inputWithToggle : null]}
          {...inputProps}
        />
        {isPassword ? (
          <Pressable
            accessibilityLabel={revealed ? 'Hide password' : 'Show password'}
            accessibilityRole="button"
            hitSlop={6}
            onPress={() => setRevealed(prev => !prev)}
            style={({pressed}) => [styles.toggle, pressed && {opacity: 0.5}]}>
            <EyeIcon open={revealed} color={revealed ? colors.primary : colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {hint ? (
        <Text
          style={[
            styles.hint,
            hintTone === 'error' ? styles.hintError : null,
            hintTone === 'success' ? styles.hintSuccess : null,
          ]}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

export default FormField;
