import React, {useMemo, useRef, useState} from 'react';
import {Animated, PixelRatio, StyleProp, StyleSheet, useWindowDimensions, View, ViewStyle} from 'react-native';
import LinearGradient from 'react-native-linear-gradient';
import Svg, {Circle, Defs, Path, RadialGradient, Stop} from 'react-native-svg';

import {PlanSummary} from '../../api/devotionalPlans';
import {useTheme} from '../../context/ThemeContext';
import {radius, spacing} from '../../theme/spacing';
import {ShareTheme, themeForFeeling} from '../../theme/feelingThemes';
import {FeelingOption} from '../../types/app';

const FEELINGS: FeelingOption[] = ['Anxious', 'Grateful', 'Lonely', 'Hopeful', 'Tired', 'Confused', 'Joyful', 'Heavy'];

type CoverPlan = Pick<PlanSummary, 'id' | 'title' | 'coverImageUrl' | 'feelings'>;

/** Small, stable number from the plan id, so each plan always gets the same artwork. */
function seed(id: number, salt: number): number {
  const x = Math.sin(id * 97.13 + salt * 13.37) * 10000;
  return x - Math.floor(x);
}

/**
 * The palette for a plan without a photo: its first feeling that has a theme in the app
 * (so "Anxious" plans are calm blues), otherwise one picked from the plan id.
 */
export function planPalette(plan: Pick<CoverPlan, 'id' | 'feelings'>): ShareTheme {
  const known = plan.feelings
    .map(f => FEELINGS.find(name => name.toLowerCase() === f.name.toLowerCase()))
    .find(Boolean);
  return themeForFeeling(known ?? FEELINGS[Math.floor(seed(plan.id, 1) * FEELINGS.length)]);
}

/** Asks Cloudinary for an image cropped to the size shown, instead of the full upload. */
export function sizedImageUrl(url: string, width: number, height: number): string {
  const marker = '/image/upload/';
  if (!url.includes('res.cloudinary.com') || !url.includes(marker)) return url;
  const scale = PixelRatio.get();
  const w = Math.round(Math.min(width * scale, 2000));
  const h = Math.round(Math.min(height * scale, 2000));
  return url.replace(marker, `${marker}c_fill,g_auto,w_${w},h_${h},q_auto/`);
}

/** Generated cover: the feeling's gradient, a soft sun and layered hills, varied per plan. */
function CoverArt({plan, width, height}: {plan: CoverPlan; width: number; height: number}) {
  const palette = planPalette(plan);
  const [deep, mid, light] = palette.gradient;
  const art = useMemo(() => {
    const sunX = width * (0.2 + seed(plan.id, 2) * 0.6);
    const sunY = height * (0.22 + seed(plan.id, 3) * 0.18);
    const sunR = Math.max(width, height) * (0.08 + seed(plan.id, 4) * 0.05);
    const hill = (base: number, amp: number, phase: number) => {
      const y = height * base;
      const a = height * amp;
      const p = phase * width;
      return [
        `M0 ${y}`,
        `C ${width * 0.25 + p * 0.2} ${y - a}, ${width * 0.45 - p * 0.1} ${y + a * 0.6}, ${width * 0.65} ${
          y - a * 0.3
        }`,
        `S ${width * 0.9} ${y - a * 0.9}, ${width} ${y - a * 0.2}`,
        `L ${width} ${height} L 0 ${height} Z`,
      ].join(' ');
    };
    return {
      sunX,
      sunY,
      sunR,
      far: hill(0.62, 0.1 + seed(plan.id, 5) * 0.08, seed(plan.id, 6)),
      near: hill(0.78, 0.08 + seed(plan.id, 7) * 0.06, seed(plan.id, 8)),
    };
  }, [plan.id, width, height]);

  return (
    <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinearGradient
        colors={[deep, mid, light]}
        start={{x: 0.1, y: 0}}
        end={{x: 0.9, y: 1}}
        style={StyleSheet.absoluteFill}
      />
      <Svg width={width} height={height} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`glow-${plan.id}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor="#FFF6DC" stopOpacity="0.95" />
            <Stop offset="0.35" stopColor="#FFE7B0" stopOpacity="0.55" />
            <Stop offset="1" stopColor="#FFE7B0" stopOpacity="0" />
          </RadialGradient>
        </Defs>
        <Circle cx={art.sunX} cy={art.sunY} r={art.sunR * 3.2} fill={`url(#glow-${plan.id})`} />
        <Circle cx={art.sunX} cy={art.sunY} r={art.sunR} fill="#FFF8E7" opacity={0.9} />
        <Path d={art.far} fill="#FFFFFF" opacity={0.12} />
        <Path d={art.near} fill={deep} opacity={0.55} />
      </Svg>
    </View>
  );
}

/**
 * A plan's cover. Shows the uploaded photo (sized by Cloudinary, faded in over the artwork so
 * there's never a blank box), or generated artwork in the plan's feeling colours. `fadeTo`
 * blends the bottom edge into a background colour.
 */
export function PlanCover({
  plan,
  width,
  height,
  radius = 0,
  fadeTo,
  style,
  children,
}: {
  plan: CoverPlan;
  width: number;
  height: number;
  radius?: number;
  /** Background colour to melt the bottom edge into, for full-bleed headers. */
  fadeTo?: string;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}) {
  const [failed, setFailed] = useState(false);
  const opacity = useRef(new Animated.Value(0)).current;
  const uri = plan.coverImageUrl && !failed ? sizedImageUrl(plan.coverImageUrl, width, height) : null;

  return (
    <View style={[{width, height, borderRadius: radius, overflow: 'hidden'}, style]}>
      <CoverArt plan={plan} width={width} height={height} />
      {uri ? (
        <Animated.Image
          source={{uri}}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
          onLoad={() =>
            Animated.timing(opacity, {
              toValue: 1,
              duration: 250,
              useNativeDriver: true,
            }).start()
          }
          onError={() => setFailed(true)}
          style={[StyleSheet.absoluteFill, {opacity}]}
        />
      ) : null}
      {fadeTo ? (
        <LinearGradient
          colors={[`${fadeTo}00`, `${fadeTo}00`, `${fadeTo}D9`, fadeTo]}
          locations={[0, 0.6, 0.86, 1]}
          style={StyleSheet.absoluteFill}
        />
      ) : null}
      {children}
    </View>
  );
}

/**
 * Full-width cover for the top of a plan screen. It runs under the see-through header, shades the
 * top so the status bar and back button stay visible, and melts into the page at the bottom.
 * `children` (the title block) go *below* the image: covers often have their own lettering, and
 * text on top of text is unreadable.
 */
export function PlanHero({
  plan,
  ratio = 0.8,
  children,
}: {
  plan: CoverPlan;
  /** Image height as a share of the screen width. */
  ratio?: number;
  children?: React.ReactNode;
}) {
  const {width} = useWindowDimensions();
  const {colors} = useTheme();
  return (
    <View>
      <PlanCover plan={plan} width={width} height={Math.round(width * ratio)} fadeTo={colors.background}>
        <LinearGradient
          colors={['rgba(0,0,0,0.38)', 'rgba(0,0,0,0)']}
          style={{position: 'absolute', top: 0, left: 0, right: 0, height: 130}}
        />
      </PlanCover>
      <View style={{paddingHorizontal: spacing.md + 2, marginTop: -spacing.md}}>{children}</View>
    </View>
  );
}

/**
 * A card with the cover on top and its text underneath on the card itself. Nothing is drawn over
 * the image, so covers with their own lettering stay readable.
 */
export function CoverCard({
  plan,
  width,
  imageHeight,
  children,
}: {
  plan: CoverPlan;
  width: number;
  imageHeight: number;
  children: React.ReactNode;
}) {
  const {colors, isDark} = useTheme();
  return (
    <View
      style={{
        width,
        borderRadius: radius.xl,
        overflow: 'hidden',
        backgroundColor: isDark ? colors.surface : colors.surfaceStrong,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: colors.border,
      }}
    >
      <PlanCover plan={plan} width={width} height={imageHeight} />
      <View style={{padding: spacing.md}}>{children}</View>
    </View>
  );
}
