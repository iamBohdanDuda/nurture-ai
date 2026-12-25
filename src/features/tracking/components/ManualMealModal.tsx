import React, { useState } from 'react';
import { Alert, Modal, ScrollView } from 'react-native';
import { ForkKnifeIcon } from 'phosphor-react-native';
import { Box, Text } from '@/theme/restyleComponents';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { useAuthStore } from '@/stores/authStore';
import { type MealLog } from '@/types/database';
import { parseDecimal } from '@/utils/number';
import { trackingService } from '../services/trackingService';

const MAX_CALORIES = 5000;
const MAX_GRAMS = 500;

const MACROS = [
  { key: 'protein', label: 'Protein (g)' },
  { key: 'carbs', label: 'Carbs (g)' },
  { key: 'fat', label: 'Fat (g)' },
] as const;
type MacroKey = (typeof MACROS)[number]['key'];

interface ManualMealModalProps {
  onClose: () => void;
  onSaved: (meal: MealLog) => void;
}

/** Mount it to open it, so every meal starts with an empty form. */
export function ManualMealModal({ onClose, onSaved }: ManualMealModalProps) {
  const userId = useAuthStore((s) => s.user?.id);
  const [name, setName] = useState('');
  const [calories, setCalories] = useState('');
  const [macros, setMacros] = useState<Record<MacroKey, string>>({ protein: '', carbs: '', fat: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSaving, setIsSaving] = useState(false);

  const save = async () => {
    if (!userId) return;
    const found: Record<string, string> = {};
    const mealName = name.trim();
    if (!mealName) found.name = 'Enter a name';
    const kcal = parseDecimal(calories, 0, MAX_CALORIES);
    if (kcal === null) found.calories = `Enter a number from 0 to ${MAX_CALORIES}`;
    const grams: Partial<Record<MacroKey, number>> = {};
    for (const { key } of MACROS) {
      if (!macros[key].trim()) continue;
      const value = parseDecimal(macros[key], 0, MAX_GRAMS);
      if (value === null) found[key] = `0 to ${MAX_GRAMS}`;
      else grams[key] = value;
    }
    setErrors(found);
    if (kcal === null || Object.keys(found).length > 0) return;

    setIsSaving(true);
    try {
      onSaved(await trackingService.logMeal(userId, mealName, null, Math.round(kcal), grams));
      onClose();
    } catch (err) {
      console.warn('Failed to save meal', err);
      Alert.alert('Not saved', 'Could not save this meal. Check your connection and try again.');
      setIsSaving(false);
    }
  };

  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <Box flex={1} backgroundColor="mainBackground">
        <ModalHeader
          title="Add a Meal"
          subtitle="Without a photo scan"
          icon={ForkKnifeIcon}
          onClose={onClose}
          closeLabel="Close add meal"
        />
        <ScrollView
          contentContainerStyle={{ padding: 16 }}
          keyboardShouldPersistTaps="handled"
          automaticallyAdjustKeyboardInsets
        >
          <Input label="Meal" value={name} onChangeText={setName} error={errors.name} maxLength={100} />
          <Input
            label="Calories (kcal)"
            value={calories}
            onChangeText={setCalories}
            error={errors.calories}
            keyboardType="decimal-pad"
            maxLength={6}
          />
          <Text variant="label" color="textSecondary" marginBottom="s">
            Optional
          </Text>
          <Box flexDirection="row" gap="s">
            {MACROS.map(({ key, label }) => (
              <Input
                key={key}
                label={label}
                value={macros[key]}
                onChangeText={(text) => setMacros((current) => ({ ...current, [key]: text }))}
                error={errors[key]}
                keyboardType="decimal-pad"
                maxLength={5}
                containerStyle={{ flex: 1 }}
              />
            ))}
          </Box>
          <Text variant="caption" color="textSecondary" marginBottom="m">
            Meals you add yourself are not checked for pregnancy safety. If you are unsure about a food, ask your
            healthcare provider.
          </Text>
          <Button title="Save Meal" onPress={save} loading={isSaving} disabled={isSaving} />
        </ScrollView>
      </Box>
    </Modal>
  );
}
