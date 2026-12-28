import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  Keyboard, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type ScrollViewProps, type TextInputProps
} from "react-native";
import { useTranslation } from "react-i18next";
import { focusScrollDelta, keyboardOverlap } from "@/lib/keyboard-layout";
import { fontSize, fontWeight, lightColors, useTheme } from "@/theme";

type FocusTarget = { input: TextInput; needsDone: boolean };
const FormFocus = createContext<(target: FocusTarget | null) => void>(() => undefined);

export function FormInput({ onFocus, onBlur, multiline, keyboardType, ...props }: TextInputProps): React.ReactElement {
  const input = useRef<TextInput>(null);
  const setFocus = useContext(FormFocus);
  const { mode } = useTheme();
  return (
    <TextInput
      ref={input}
      keyboardAppearance={mode}
      keyboardType={keyboardType}
      multiline={multiline}
      returnKeyType={multiline ? "default" : "done"}
      submitBehavior={multiline ? "newline" : "blurAndSubmit"}
      {...props}
      onFocus={event => {
        if (input.current) {
          const needsDone = Boolean(multiline) || ["phone-pad", "number-pad", "decimal-pad", "numeric"].includes(keyboardType ?? "");
          setFocus({ input: input.current, needsDone });
        }
        onFocus?.(event);
      }}
      onBlur={event => {
        setFocus(null);
        onBlur?.(event);
      }}
    />
  );
}

export function KeyboardForm({ children, ...props }: ScrollViewProps): React.ReactElement {
  const { colors, isDark } = useTheme();
  const { t } = useTranslation();
  const frame = useRef<View>(null);
  const viewport = useRef<View>(null);
  const scroll = useRef<ScrollView>(null);
  const offset = useRef(0);
  const focus = useRef<FocusTarget | null>(null);
  const [bottom, setBottom] = useState(0);
  const [showDone, setShowDone] = useState(false);

  const revealField = useCallback(() => {
    const input = focus.current?.input;
    if (!input || !Keyboard.isVisible()) return;
    viewport.current?.measureInWindow((_, top, _width, height) => {
      input.measureInWindow((_, fieldTop, _width, fieldHeight) => {
        if (focus.current?.input !== input || !height || !fieldHeight) return;
        const delta = focusScrollDelta(fieldTop - top, fieldHeight, height);
        if (delta) scroll.current?.scrollTo({ y: Math.max(0, offset.current + delta), animated: true });
      });
    });
  }, []);

  // Android uses adjustNothing. Only inset the actual overlap, so a modal
  // already resized by the OS never gets a second keyboard-sized gap.
  const syncKeyboard = useCallback(() => {
    const metrics = Keyboard.metrics?.();
    if (!metrics || !focus.current) {
      setBottom(0);
      setShowDone(false);
      return;
    }
    frame.current?.measureInWindow((_, top, _width, height) => {
      if (!focus.current || !Keyboard.isVisible()) return;
      setBottom(keyboardOverlap(top, height, metrics.screenY));
      setShowDone(focus.current.needsDone);
      revealField();
    });
  }, [revealField]);

  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", syncKeyboard);
    const hide = Keyboard.addListener("keyboardDidHide", syncKeyboard);
    return () => { show.remove(); hide.remove(); };
  }, [syncKeyboard]);

  const setFocus = useCallback((target: FocusTarget | null) => {
    focus.current = target;
    syncKeyboard();
  }, [syncKeyboard]);

  return (
    <FormFocus.Provider value={setFocus}>
      <View ref={frame} collapsable={false} style={[styles.fill, { paddingBottom: bottom }]} onLayout={syncKeyboard}>
        <View ref={viewport} collapsable={false} style={styles.fill} onLayout={revealField}>
          <ScrollView
            {...props}
            ref={scroll}
            keyboardDismissMode="on-drag"
            keyboardShouldPersistTaps="handled"
            scrollEventThrottle={16}
            onScroll={event => { offset.current = event.nativeEvent.contentOffset.y; }}
          >
            {children}
          </ScrollView>
        </View>
        {showDone && (
          <View style={[styles.toolbar, { backgroundColor: colors.surface, borderColor: colors.borderStrong }]}>
            <Pressable accessibilityRole="button" style={styles.done} onPress={Keyboard.dismiss}>
              <Text style={[styles.label, { color: isDark ? lightColors.brandMuted : colors.brand }]}>
                {t("common.done")}
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </FormFocus.Provider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  toolbar: { borderTopWidth: StyleSheet.hairlineWidth, alignItems: "flex-end" },
  done: { minHeight: 44, minWidth: 64, paddingHorizontal: 18, justifyContent: "center" },
  label: { fontSize: fontSize.title, fontWeight: fontWeight.semibold }
});
