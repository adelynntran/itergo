import type { PropsWithChildren, ReactNode } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path, Pattern, Rect, Defs } from 'react-native-svg';

import { ink, line, maxWidth, mono, monoBold, paper, soft } from '@/theme';

type TxtProps = TextProps & { bold?: boolean; quiet?: boolean; size?: number };

export function Txt({ bold, quiet, size = 16, style, ...props }: TxtProps) {
  return (
    <Text
      style={[
        {
          fontFamily: bold ? monoBold : mono,
          fontSize: size,
          lineHeight: Math.round(size * 1.4),
          color: quiet ? soft : ink,
        },
        style,
      ]}
      {...props}
    />
  );
}

export function Screen({ children, tab }: PropsWithChildren<{ tab?: boolean }>) {
  return (
    <SafeAreaView edges={tab ? ['top', 'left', 'right'] : undefined} style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children }: PropsWithChildren) {
  return (
    <Txt role="heading" bold size={24} style={styles.title}>
      {children}
    </Txt>
  );
}

// iOS can't draw a dashed line on one side only, so this shows the top edge of a dashed box.
export function Dashes() {
  return (
    <View style={styles.dashes}>
      <View style={styles.dashedBox} />
    </View>
  );
}

export function Line({ left, right, bold }: { left: string; right?: ReactNode; bold?: boolean }) {
  return (
    <View style={styles.line}>
      <Txt bold={bold} style={[styles.shrink, bold && styles.caps]}>
        {left}
      </Txt>
      <Txt bold={bold} style={[styles.right, bold && styles.caps]}>
        {right}
      </Txt>
    </View>
  );
}

export function Field({ label, style, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Txt>{label}</Txt>
      <TextInput
        aria-label={label}
        placeholderTextColor={soft}
        style={[styles.input, style]}
        {...input}
      />
    </View>
  );
}

type ButtonProps = { label: string; onPress: () => void; busy?: boolean; quiet?: boolean };

export function Button({ label, onPress, busy = false, quiet = false }: ButtonProps) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => [styles.button, quiet && styles.outline, (pressed || busy) && styles.dim]}>
      {busy ? (
        <ActivityIndicator color={quiet ? ink : paper} />
      ) : (
        <Txt bold size={17} style={[styles.center, !quiet && { color: paper }]}>
          {label}
        </Txt>
      )}
    </Pressable>
  );
}

export function TextButton({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      role="button"
      onPress={onPress}
      style={({ pressed }) => [styles.textButton, pressed && styles.dim]}>
      <Txt style={styles.underline}>{label}</Txt>
    </Pressable>
  );
}

type Choice<T> = { value: T; label: string };
type ChoicesProps<T> = {
  label: string;
  options: Choice<T>[];
  chosen: (value: T) => boolean;
  onChoose: (value: T) => void;
  oneLine?: boolean;
};

export function Choices<T>({ label, options, chosen, onChoose, oneLine }: ChoicesProps<T>) {
  const buttons = options.map(({ value, label: name }) => {
    const on = chosen(value);
    return (
      <Pressable
        key={name}
        role="button"
        aria-pressed={on}
        onPress={() => onChoose(value)}
        style={[styles.choice, on && { backgroundColor: ink }]}>
        <Txt style={on ? { color: paper } : styles.underline}>{name}</Txt>
      </Pressable>
    );
  });
  return oneLine ? (
    <ScrollView
      horizontal
      aria-label={label}
      showsHorizontalScrollIndicator={false}
      style={styles.choiceRow}
      contentContainerStyle={{ paddingHorizontal: 10 }}>
      {buttons}
    </ScrollView>
  ) : (
    <View role="group" aria-label={label} style={styles.choiceWrap}>
      {buttons}
    </View>
  );
}

export function Problem({ children }: PropsWithChildren) {
  if (!children) return null;
  return (
    <Txt role="alert" bold>
      {children}
    </Txt>
  );
}

export function Heart({ full }: { full: boolean }) {
  return (
    <Svg width={22} height={22} viewBox="0 0 32 32">
      <Path
        d="M16 27C9 21 4 17 4 11C4 4 13 3 16 10C19 3 28 4 28 11C28 17 23 22 16 27Z"
        fill={full ? ink : 'none'}
        stroke={ink}
        strokeWidth={2.8}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

type SheetProps = PropsWithChildren<{ title: string; onClose: () => void; still?: boolean }>;

export function Sheet({ title, onClose, still, children }: SheetProps) {
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.sheetPage}>
        <Pressable aria-hidden tabIndex={-1} style={styles.shade} onPress={onClose} />
        <View role="dialog" aria-label={title} style={styles.sheet}>
          <Svg width="100%" height={9} style={{ marginBottom: -1 }}>
            <Defs>
              <Pattern id="torn" width={18} height={9} patternUnits="userSpaceOnUse">
                <Path d="M0 9L9 0L18 9Z" fill={paper} />
              </Pattern>
            </Defs>
            <Rect width="100%" height={9} fill="url(#torn)" />
          </Svg>
          <View style={styles.sheetTop}>
            <Txt role="heading" bold size={20} style={[styles.shrink, styles.caps]}>
              {title}
            </Txt>
            <TextButton label="Close" onPress={onClose} />
          </View>
          {still ? (
            <View style={[styles.sheetBody, styles.sheetContent]}>{children}</View>
          ) : (
            <ScrollView
              style={styles.sheetBody}
              contentContainerStyle={styles.sheetContent}
              keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth,
    alignSelf: 'center',
    padding: 20,
    gap: 16,
  },
  title: { textAlign: 'center', textTransform: 'uppercase' },
  dashes: { height: 1.5, overflow: 'hidden' },
  dashedBox: { height: 6, borderWidth: 1.5, borderStyle: 'dashed', borderColor: line },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingVertical: 2 },
  shrink: { flexShrink: 1 },
  right: { flexShrink: 1, textAlign: 'right' },
  caps: { textTransform: 'uppercase' },
  center: { textAlign: 'center' },
  underline: { textDecorationLine: 'underline', textDecorationColor: line },
  field: { gap: 6 },
  input: {
    minHeight: 50,
    borderWidth: 1.5,
    borderColor: ink,
    paddingHorizontal: 12,
    fontFamily: mono,
    fontSize: 16,
    color: ink,
    outlineColor: ink,
  },
  button: {
    minHeight: 52,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink,
    borderWidth: 1.5,
    borderColor: ink,
  },
  outline: { backgroundColor: 'transparent' },
  dim: { opacity: 0.6 },
  textButton: { minHeight: 44, minWidth: 48, justifyContent: 'center' },
  choice: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  choiceRow: { flexGrow: 0, marginHorizontal: -20 },
  choiceWrap: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -10 },
  sheetPage: { flex: 1, justifyContent: 'flex-end', alignItems: 'center' },
  shade: { ...StyleSheet.absoluteFill, backgroundColor: ink, opacity: 0.6 },
  sheet: { width: '100%', maxWidth, maxHeight: '92%' },
  sheetTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 6,
    backgroundColor: paper,
  },
  sheetBody: { flexShrink: 1, backgroundColor: paper },
  sheetContent: { padding: 20, paddingTop: 8, paddingBottom: 32, gap: 14 },
});

export const link = {
  fontFamily: mono,
  fontSize: 16,
  color: ink,
  paddingVertical: 12,
  textDecorationLine: 'underline',
} as const;
