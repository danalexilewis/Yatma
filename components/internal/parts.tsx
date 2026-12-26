import { useState, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native'
import { useColors, useStyles } from './look.tsx'
import { digits, radius, space, type Colors } from '../../theme.ts'
import { spacePresses } from './keys.ts'

// The small controls every screen shares, so a button looks and behaves the same everywhere.

type ButtonProps = {
  label: string
  onPress: () => void
  // `main` is the one thing to do here. `soft` is anything else. `quiet` is a way out.
  kind?: 'main' | 'soft' | 'quiet' | 'danger'
  icon?: ReactNode
  disabled?: boolean
  // For a button that shows and hides something: whether it is showing.
  expanded?: boolean
}

export function Button({ label, onPress, kind = 'soft', icon, disabled = false, expanded }: ButtonProps) {
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      aria-disabled={disabled}
      aria-expanded={expanded}
      style={({ pressed }) => [styles.button, styles[kind], pressed && styles.pressed, disabled && styles.disabled]}
    >
      {icon}
      <Text style={[styles.label, kind === 'main' && styles.mainLabel, kind === 'danger' && styles.dangerLabel]}>
        {label}
      </Text>
    </Pressable>
  )
}

type IconButtonProps = { label: string; onPress: () => void; children: ReactNode; disabled?: boolean; filled?: boolean }

// A square button with only an icon. `label` is read aloud.
export function IconButton({ label, onPress, children, disabled = false, filled = false }: IconButtonProps) {
  const styles = useStyles(makeStyles)
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={disabled}
      style={({ pressed }) => [styles.icon, filled && styles.filled, pressed && styles.pressed, disabled && styles.disabled]}
    >
      {children}
    </Pressable>
  )
}

// A button that asks once more before it does something hard to undo.
export function ConfirmButton({ label, ask, yes, onConfirm }: { label: string; ask: string; yes: string; onConfirm: () => void }) {
  const styles = useStyles(makeStyles)
  const [asking, setAsking] = useState(false)
  if (!asking) return <Button label={label} kind="danger" onPress={() => setAsking(true)} />
  function confirm() {
    setAsking(false)
    onConfirm()
  }
  return (
    <View style={styles.confirm}>
      <Text style={styles.body}>{ask}</Text>
      <View style={styles.row}>
        <Button label={yes} kind="danger" onPress={confirm} />
        <Button label="Cancel" kind="quiet" onPress={() => setAsking(false)} />
      </View>
    </View>
  )
}

export function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.heading}>
        {title}
      </Text>
      {note && <Text style={styles.note}>{note}</Text>}
      {children}
    </View>
  )
}

export function Note({ children }: { children: ReactNode }) {
  const styles = useStyles(makeStyles)
  return <Text style={styles.note}>{children}</Text>
}

// Why something was refused.
export function Problem({ message }: { message: string }) {
  const styles = useStyles(makeStyles)
  if (message === '') return null
  return (
    <Text accessibilityLiveRegion="polite" style={styles.problem}>
      {message}
    </Text>
  )
}

type FieldProps = TextInputProps & { label: string; hint?: string }

export function Field({ label, hint, style, ...input }: FieldProps) {
  const colors = useColors()
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        style={[styles.input, input.multiline && styles.tall, style]}
        {...input}
      />
      {hint && <Text style={styles.note}>{hint}</Text>}
    </View>
  )
}

type ChipsProps<T extends string> = {
  label: string
  options: { value: T; label: string }[]
  value: T
  onChange: (value: T) => void
  // Leaves out the label above, when the choices speak for themselves.
  bare?: boolean
}

// A few choices in a row, of which one is chosen.
export function Chips<T extends string>({ label, options, value, onChange, bare = false }: ChipsProps<T>) {
  const styles = useStyles(makeStyles)
  return (
    <View style={styles.field}>
      {!bare && <Text style={styles.fieldLabel}>{label}</Text>}
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
        {options.map((option) => {
          const chosen = option.value === value
          return (
            <Pressable
              key={option.value}
              onPress={() => onChange(option.value)}
              accessibilityRole="radio"
              aria-checked={chosen}
              {...spacePresses(() => onChange(option.value))}
              style={[styles.chip, chosen && styles.chosen]}
            >
              <Text style={[styles.chipLabel, chosen && styles.chosenLabel]}>{option.label}</Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

type StepperProps = {
  label: string
  value: number
  text: string
  step: number
  min: number
  max: number
  onChange: (value: number) => void
}

// A number with a button either side. `text` is how the number reads.
export function Stepper({ label, value, text, step, min, max, onChange }: StepperProps) {
  const styles = useStyles(makeStyles)
  // From 32, five fewer is 30 and five more is 35: the steps land on round numbers.
  const less = Math.max(min, Math.ceil(value / step) * step - step)
  const more = Math.min(max, Math.floor(value / step) * step + step)
  return (
    <View style={styles.stepper}>
      <Text style={[styles.fieldLabel, styles.grow]}>{label}</Text>
      <IconButton label={'Less: ' + label} filled disabled={value <= min} onPress={() => onChange(less)}>
        <Text style={styles.sign}>−</Text>
      </IconButton>
      <Text style={[styles.value, digits]}>{text}</Text>
      <IconButton label={'More: ' + label} filled disabled={value >= max} onPress={() => onChange(more)}>
        <Text style={styles.sign}>+</Text>
      </IconButton>
    </View>
  )
}

const makeStyles = (colors: Colors) => StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
    minHeight: 44,
    paddingHorizontal: space.lg,
    borderRadius: radius.sm,
  },
  main: { backgroundColor: colors.accent },
  soft: { backgroundColor: colors.accentSoft },
  quiet: { backgroundColor: 'transparent' },
  danger: { backgroundColor: 'transparent' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  label: { fontSize: 15, fontWeight: '600', color: colors.accent },
  mainLabel: { color: colors.onAccent },
  dangerLabel: { color: colors.danger },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  filled: { backgroundColor: colors.wash },
  confirm: { gap: space.sm, padding: space.lg, borderRadius: radius.md, backgroundColor: colors.wash },
  body: { fontSize: 15, lineHeight: 21, color: colors.ink },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  section: { gap: space.md },
  heading: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, color: colors.ink },
  note: { fontSize: 14, lineHeight: 20, color: colors.muted },
  problem: { fontSize: 14, lineHeight: 20, color: colors.danger },
  field: { gap: space.sm },
  fieldLabel: { fontSize: 15, fontWeight: '600', color: colors.ink },
  input: {
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    fontSize: 16,
    color: colors.ink,
  },
  tall: { minHeight: 104, textAlignVertical: 'top' },
  chip: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: space.md,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  chosen: { borderColor: colors.accent, backgroundColor: colors.accentSoft },
  chipLabel: { fontSize: 14, fontWeight: '500', color: colors.muted },
  chosenLabel: { fontWeight: '700', color: colors.accent },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  grow: { flex: 1 },
  sign: { fontSize: 20, fontWeight: '600', color: colors.accent },
  value: { minWidth: 78, textAlign: 'center', fontSize: 15, fontWeight: '600', color: colors.ink },
})
