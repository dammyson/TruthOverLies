import React, { useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import AuthCard from '../../components/AuthCard';
import FormField from '../../components/FormField';
import MessageBanner from '../../components/MessageBanner';
import PrimaryButton from '../../components/PrimaryButton';
import ScreenShell from '../../components/ScreenShell';
import TermsModal from '../../components/TermsModal';
import { useAppContext } from '../../context/AppContext';
import { useTheme } from '../../context/ThemeContext';
import useTransitionAction from '../../hooks/useTransitionAction';
import { AuthStackParamList } from '../../navigation/AuthNavigator';

type Props = NativeStackScreenProps<AuthStackParamList, 'Signup'>;

function SignupScreen({ navigation }: Props) {
  const { authMessage, authMessageTone, clearAuthMessage, signup } =
    useAppContext();
  const { colors } = useTheme();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [termsVisible, setTermsVisible] = useState(false);
  const { isTransitioning, runWithTransition } = useTransitionAction();
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  const confirmHint =
    confirmPassword.length === 0
      ? undefined
      : confirmPassword === password
        ? { text: 'Passwords match', tone: 'success' as const }
        : { text: "Passwords don't match yet", tone: 'error' as const };

  const submit = () => {
    runWithTransition(() =>
      signup(fullName, email, password, confirmPassword),
    );
  };

  const styles = useMemo(
    () =>
      StyleSheet.create({
        termsRow: {
          flexDirection: 'row',
          alignItems: 'center',
          marginTop: 2,
        },
        checkbox: {
          width: 22,
          height: 22,
          borderRadius: 7,
          borderWidth: 1.5,
          borderColor: colors.border,
          backgroundColor: colors.surfaceSoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 10,
        },
        checkboxChecked: {
          borderColor: colors.primary,
          backgroundColor: colors.primary,
        },
        termsText: {
          flex: 1,
          fontSize: 13,
          lineHeight: 20,
          color: colors.muted,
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
      <AuthCard
        subtitle="Join Truth Over Lies to begin your devotional journey."
        title="Create Account"
      >
        <MessageBanner message={authMessage} tone={authMessageTone} />
        <FormField
          autoCapitalize="words"
          autoComplete="name"
          icon="user"
          label="Full Name"
          onChangeText={value => {
            clearAuthMessage();
            setFullName(value);
          }}
          onSubmitEditing={() => emailRef.current?.focus()}
          placeholder="Your name"
          returnKeyType="next"
          submitBehavior="submit"
          textContentType="name"
          value={fullName}
        />
        <FormField
          ref={emailRef}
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
          icon="lock"
          label="Password"
          onChangeText={value => {
            clearAuthMessage();
            setPassword(value);
          }}
          onSubmitEditing={() => confirmRef.current?.focus()}
          placeholder="Create a password"
          returnKeyType="next"
          secureTextEntry
          submitBehavior="submit"
          value={password}
        />
        <FormField
          ref={confirmRef}
          autoCapitalize="none"
          hint={confirmHint?.text}
          hintTone={confirmHint?.tone}
          icon="lock"
          label="Confirm Password"
          onChangeText={value => {
            clearAuthMessage();
            setConfirmPassword(value);
          }}
          placeholder="Re-enter your password"
          returnKeyType="done"
          secureTextEntry
          value={confirmPassword}
        />
        <View style={styles.termsRow}>
          <Pressable
            accessibilityLabel="Accept Terms and Conditions"
            accessibilityRole="checkbox"
            accessibilityState={{ checked: acceptedTerms }}
            hitSlop={10}
            onPress={() => setAcceptedTerms(prev => !prev)}
            style={[styles.checkbox, acceptedTerms && styles.checkboxChecked]}
          >
            {acceptedTerms ? (
              <Svg width={14} height={14} viewBox="0 0 24 24" fill="none">
                <Path
                  d="M5 12.5l4.5 4.5L19 7.5"
                  stroke={colors.white}
                  strokeWidth={3}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </Svg>
            ) : null}
          </Pressable>
          <Text style={styles.termsText}>
            I agree to the{' '}
            <Text
              onPress={() => setTermsVisible(true)}
              style={styles.footerLink}
            >
              Terms & Conditions
            </Text>
          </Text>
        </View>
        <PrimaryButton
          disabled={!acceptedTerms}
          label="Create Account"
          loading={isTransitioning}
          onPress={submit}
        />
        <Pressable
          accessibilityRole="button"
          onPress={() => navigation.navigate('Login')}
        >
          <Text style={styles.footerText}>
            Already have an account?{' '}
            <Text style={styles.footerLink}>Log in</Text>
          </Text>
        </Pressable>
      </AuthCard>
      <TermsModal
        onAccept={() => {
          setAcceptedTerms(true);
          setTermsVisible(false);
        }}
        onClose={() => setTermsVisible(false)}
        visible={termsVisible}
      />
    </ScreenShell>
  );
}

export default SignupScreen;
