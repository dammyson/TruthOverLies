import React, { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import AuthCard from '../../components/AuthCard';
import FormField from '../../components/FormField';
import MessageBanner from '../../components/MessageBanner';
import PrimaryButton from '../../components/PrimaryButton';
import ScreenShell from '../../components/ScreenShell';
import { useAppContext } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import useTransitionAction from '../../hooks/useTransitionAction';
import { AuthStackParamList } from '../../navigation/AuthNavigator';

type Props = NativeStackScreenProps<AuthStackParamList, 'Login'>;

function LoginScreen({ navigation }: Props) {
  const {
    authMessage,
    authMessageTone,
    clearAuthMessage,
    login,
    loginAsGuest,
  } = useAppContext();
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const passwordRef = useRef<TextInput>(null);
  const { isTransitioning: isLoggingIn, runWithTransition: runLogin } =
    useTransitionAction();
  const { isTransitioning: isGuestLoading, runWithTransition: runGuest } =
    useTransitionAction();

  const styles = useMemo(
    () =>
      StyleSheet.create({
        divider: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 4,
          marginBottom: 12,
        },
        dividerLine: {
          flex: 1,
          height: StyleSheet.hairlineWidth,
          backgroundColor: colors.border,
        },
        dividerText: {
          marginHorizontal: 12,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: '600',
          color: colors.muted,
          letterSpacing: 0.5,
        },
        guestButton: {
          minHeight: 50,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: colors.border,
          backgroundColor: colors.surfaceStrong,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: 12,
        },
        guestButtonDisabled: {
          opacity: 0.82,
        },
        guestButtonText: {
          fontSize: 14,
          lineHeight: 20,
          fontWeight: '700',
          color: colors.primaryDark,
        },
        forgotWrap: { alignSelf: 'flex-end' },
        forgotLink: {
          fontSize: 13,
          lineHeight: 20,
          color: colors.primaryDark,
          fontWeight: '600',
          textAlign: 'right',
          marginBottom: 4,
          marginTop: -2,
        },
        footerText: {
          fontSize: 13,
          lineHeight: 20,
          color: colors.muted,
          textAlign: 'center',
        },
        footerLink: {
          color: colors.primaryDark,
          fontWeight: '700',
        },
      }),
    [colors],
  );

  return (
    <ScreenShell keyboardAware>
      <AuthCard subtitle="Log in to continue." title="Welcome Back">
        <MessageBanner message={authMessage} tone={authMessageTone} />
        <FormField
          autoCapitalize="none"
          autoComplete="email"
          autoCorrect={false}
          icon="mail"
          keyboardType="email-address"
          label="Email"
          onChangeText={value => {
            clearAuthMessage();
            setEmail(value);
          }}
          onSubmitEditing={() => passwordRef.current?.focus()}
          placeholder="you@example.com"
          returnKeyType="next"
          submitBehavior="submit"
          textContentType="emailAddress"
          value={email}
        />
        <FormField
          ref={passwordRef}
          autoCapitalize="none"
          autoComplete="current-password"
          icon="lock"
          label="Password"
          onChangeText={value => {
            clearAuthMessage();
            setPassword(value);
          }}
          onSubmitEditing={() => {
            runLogin(() => login(email, password));
          }}
          placeholder="Enter your password"
          returnKeyType="go"
          secureTextEntry
          textContentType="password"
          value={password}
        />
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={() => navigation.navigate('ForgotPassword')}
          style={styles.forgotWrap}>
          <Text style={styles.forgotLink}>Forgot password?</Text>
        </Pressable>
        <PrimaryButton
          label="Log In"
          loading={isLoggingIn}
          onPress={() => {
            runLogin(() => login(email, password));
          }}
        />
        <View style={styles.divider}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>OR</Text>
          <View style={styles.dividerLine} />
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={isGuestLoading}
          onPress={() => {
            runGuest(() => loginAsGuest());
          }}
          style={[
            styles.guestButton,
            isGuestLoading ? styles.guestButtonDisabled : null,
          ]}
        >
          {isGuestLoading ? (
            <ActivityIndicator color={colors.primaryDark} />
          ) : (
            <Text style={styles.guestButtonText}>Continue as Guest</Text>
          )}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Signup')}
        >
          <Text style={styles.footerText}>
            Don't have an account?{' '}
            <Text style={styles.footerLink}>Sign up</Text>
          </Text>
        </Pressable>
      </AuthCard>
    </ScreenShell>
  );
}

export default LoginScreen;
