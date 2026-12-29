import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, StyleSheet, View } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/theme";

const SQUARES = [
  { x: 0, y: 0, delayMs: 0 },
  { x: 20, y: 0, delayMs: 230 },
  { x: 0, y: 20, delayMs: 220 },
  { x: 20, y: 20, delayMs: 450 }
] as const;

type FourSquareLoaderProps = {
  size?: "default" | "compact";
};

export function FourSquareLoader({ size = "default" }: FourSquareLoaderProps): React.ReactElement {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const dimension = size === "compact" ? 24 : 40;
  const scale = dimension / 40;
  const values = useRef(SQUARES.map(() => new Animated.Value(1))).current;
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) {
        setReduceMotion(enabled);
      }
    });
    const subscription = AccessibilityInfo.addEventListener("reduceMotionChanged", setReduceMotion);
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      values.forEach((value) => value.setValue(1));
      return;
    }

    const animations = values.map((value, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(SQUARES[index]?.delayMs ?? 0),
          Animated.timing(value, {
            toValue: 0,
            duration: 450,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true
          }),
          Animated.timing(value, {
            toValue: 1,
            duration: 450,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true
          }),
          Animated.delay(1000)
        ])
      )
    );

    animations.forEach((animation) => animation.start());
    return () => {
      animations.forEach((animation) => animation.stop());
    };
  }, [reduceMotion, values]);

  const styles = useMemo(() => createStyles(dimension), [dimension]);

  return (
    <View
      style={styles.root}
      accessibilityRole="progressbar"
      accessibilityLabel={t("common.loading")}
    >
      {SQUARES.map((square, index) => (
        <Animated.View
          key={`${square.x}-${square.y}`}
          style={[
            styles.square,
            {
              width: 20 * scale,
              height: 20 * scale,
              left: square.x * scale,
              top: square.y * scale,
              backgroundColor: colors.brand,
              transform: [{ scale: values[index] ?? 1 }]
            }
          ]}
        />
      ))}
    </View>
  );
}

function createStyles(dimension: number) {
  return StyleSheet.create({
    root: {
      width: dimension,
      height: dimension
    },
    square: {
      position: "absolute"
    }
  });
}
