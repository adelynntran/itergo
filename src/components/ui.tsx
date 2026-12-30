import type { PropsWithChildren } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export function Screen({ children }: PropsWithChildren) {
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {children}
      </ScrollView>
    </SafeAreaView>
  );
}

export function Title({ children }: PropsWithChildren) {
  return (
    <Text role="heading" style={styles.title}>
      {children}
    </Text>
  );
}

export function Field({ label, ...input }: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput aria-label={label} style={styles.input} {...input} />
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
      style={({ pressed }) => [
        styles.button,
        quiet && styles.quiet,
        (pressed || busy) && styles.dim,
      ]}>
      {busy ? (
        <ActivityIndicator color={quiet ? ink : paper} />
      ) : (
        <Text style={[styles.buttonText, quiet && styles.quietText]}>{label}</Text>
      )}
    </Pressable>
  );
}

export function Problem({ children }: PropsWithChildren) {
  if (!children) return null;
  return (
    <Text role="alert" style={styles.problem}>
      {children}
    </Text>
  );
}

const ink = '#1c1c1c';
const paper = '#ffffff';

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: paper },
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: 24,
    gap: 16,
  },
  title: { fontSize: 28, fontWeight: '600', color: ink },
  field: { gap: 6 },
  label: { fontSize: 15, color: ink },
  input: {
    minHeight: 48,
    borderWidth: 1,
    borderColor: '#767676',
    borderRadius: 4,
    paddingHorizontal: 12,
    fontSize: 16,
    color: ink,
  },
  button: {
    minHeight: 48,
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: ink,
  },
  buttonText: { fontSize: 16, fontWeight: '600', color: paper },
  quiet: { backgroundColor: 'transparent', borderWidth: 1, borderColor: ink },
  quietText: { color: ink },
  dim: { opacity: 0.6 },
  problem: { fontSize: 15, color: '#a11212' },
});
