import React, { useRef, useState } from 'react';
import { TextInput, Alert, Modal } from 'react-native';
import { useTheme } from '@shopify/restyle';
import { router } from 'expo-router';
import Swipeable, { type SwipeableMethods } from 'react-native-gesture-handler/ReanimatedSwipeable';
import {
  BellIcon,
  CaretRightIcon,
  CheckIcon,
  PencilSimpleIcon,
  TrashIcon,
} from 'phosphor-react-native';
import { CloseButton } from '@/components/layout/CloseButton';
import { Card, Box, Text } from '@/theme/restyleComponents';
import { Touchable } from '@/components/primitives/Touchable';
import { Button } from '@/components/ui/Button';
import { FeatureIcon } from '@/components/ui/FeatureIcon';
import { getAllVitamins, useTrackingStore, type VitaminItem } from '@/stores/trackingStore';
import { trackingService } from '../services/trackingService';
import { reminderService } from '@/features/notifications/services/reminderService';
import { useAuthStore } from '@/stores/authStore';
import { type Theme } from '@/theme/theme';
import { FEATURES } from '@/theme/features';
import { TYPE_SCALE } from '@/theme/typography';

export function VitaminChecklist() {
  const theme = useTheme<Theme>();
  const user = useAuthStore((s) => s.user);
  const {
    vitaminsTaken,
    toggleVitamin,
    customVitamins,
    hiddenDefaultVitamins,
    renamedDefaultVitamins,
    addCustomVitamin,
    updateVitamin,
    removeVitamin,
  } = useTrackingStore();
  const [newVitaminName, setNewVitaminName] = useState('');
  const [editingVitamin, setEditingVitamin] = useState<VitaminItem | null>(null);
  const [editVitaminName, setEditVitaminName] = useState('');
  const openSwipeableRef = useRef<SwipeableMethods | null>(null);
  const swipeableRefs = useRef<Record<string, SwipeableMethods | null>>({});

  const allVitamins = getAllVitamins({
    customVitamins,
    hiddenDefaultVitamins,
    renamedDefaultVitamins,
  });

  const handleToggle = async (vitaminId: string, vitaminName: string) => {
    if (!user?.id) return;
    const isTaken = () => useTrackingStore.getState().vitaminsTaken.includes(vitaminId);
    const isAdding = !isTaken();

    try {
      if (isAdding) {
        toggleVitamin(vitaminId);
        await trackingService.logVitamin(user.id, vitaminName);
      } else {
        // Server first: a log sync running right now would otherwise tick it again.
        await trackingService.deleteVitaminToday(user.id, vitaminName);
        if (isTaken()) toggleVitamin(vitaminId);
      }
    } catch (err) {
      console.warn('Failed to sync vitamin log', err);
      if (isAdding && isTaken()) toggleVitamin(vitaminId); // undo the tick, it wasn't saved
      Alert.alert('Not saved', 'Could not save this vitamin. Check your connection and try again.');
      return;
    }

    try {
      // Un-ticking brings today's reminder back.
      if (isAdding) await reminderService.afterVitaminLogged(vitaminId);
      else await reminderService.syncNotificationsForUser(user.id);
    } catch (error) {
      console.warn('Failed to update pill reminders', error);
    }
  };

  const handleAddCustom = () => {
    if (!newVitaminName.trim()) return;
    if (customVitamins.length >= 15) {
      Alert.alert('Limit Reached', 'You can add up to 15 custom vitamins.');
      return;
    }
    const success = addCustomVitamin(newVitaminName);
    if (success) {
      setNewVitaminName('');
    }
  };

  const openEditModal = (vitamin: VitaminItem, swipeable: SwipeableMethods) => {
    swipeable.close();
    setEditingVitamin(vitamin);
    setEditVitaminName(vitamin.name);
  };

  const closeEditModal = () => {
    setEditingVitamin(null);
    setEditVitaminName('');
  };

  const handleSaveEdit = () => {
    if (!editingVitamin || !editVitaminName.trim()) return;
    const saved = updateVitamin(editingVitamin.id, editVitaminName);
    if (saved) {
      closeEditModal();
    }
  };

  const handleRemove = (vitaminId: string, swipeable: SwipeableMethods) => {
    swipeable.close();
    removeVitamin(vitaminId);
  };

  return (
    <Card
      variant="elevated"
      marginBottom="m"
      padding="m"
      style={{ borderRadius: 24 }}
    >
      <Box flexDirection="row" alignItems="center" justifyContent="space-between" marginBottom="m">
        <Box flexDirection="row" alignItems="center">
          <FeatureIcon feature="vitamins" />
          <Text variant="h3" marginLeft="s">Daily Vitamins</Text>
        </Box>
        <Text variant="caption" color="textMuted">
          Custom: {customVitamins.length}/15
        </Text>
      </Box>

      {/* Vitamin Checklist Items */}
      <Box marginBottom="m">
        {allVitamins.length === 0 ? (
          <Box
            padding="m"
            borderRadius="m"
            backgroundColor="warmSurfaceSoft"
            alignItems="center"
          >
            <Text variant="caption" color="textMuted">
              No vitamins added yet. Add one below.
            </Text>
          </Box>
        ) : (
          allVitamins.map((vit) => {
            const isTaken = vitaminsTaken.includes(vit.id);

            return (
              <Box
                key={vit.id}
                marginBottom="s"
                borderWidth={1}
                style={{
                  borderRadius: 14,
                  borderColor: isTaken ? theme.colors[FEATURES.vitamins.color] : theme.colors.border,
                  backgroundColor: isTaken ? theme.colors[FEATURES.vitamins.soft] : theme.colors.surfaceFrosted,
                  overflow: 'hidden',
                }}
              >
                <Swipeable
                  ref={(ref) => {
                    if (ref) {
                      swipeableRefs.current[vit.id] = ref;
                    } else {
                      delete swipeableRefs.current[vit.id];
                    }
                  }}
                  overshootRight={false}
                  rightThreshold={40}
                  onSwipeableWillOpen={() => {
                    const current = swipeableRefs.current[vit.id] ?? null;
                    if (openSwipeableRef.current && openSwipeableRef.current !== current) {
                      openSwipeableRef.current.close();
                    }
                    openSwipeableRef.current = current;
                  }}
                  onSwipeableClose={() => {
                    if (openSwipeableRef.current === swipeableRefs.current[vit.id]) {
                      openSwipeableRef.current = null;
                    }
                  }}
                  renderRightActions={(_progress, _translation, swipeableMethods) => (
                    <Box flexDirection="row" alignItems="stretch" paddingLeft="s" gap="xs">
                      <Touchable
                        onPress={() => openEditModal(vit, swipeableMethods)}
                        activeScale={0.94}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit ${vit.name}`}
                        style={{ justifyContent: 'center' }}
                      >
                        <Box
                          width={46}
                          flex={1}
                          backgroundColor="primaryLight"
                          alignItems="center"
                          justifyContent="center"
                          style={{ borderRadius: 14 }}
                        >
                          <PencilSimpleIcon size={18} color={theme.colors.primary} weight="bold" />
                        </Box>
                      </Touchable>
                      <Touchable
                        onPress={() => handleRemove(vit.id, swipeableMethods)}
                        activeScale={0.94}
                        accessibilityRole="button"
                        accessibilityLabel={`Remove ${vit.name}`}
                        style={{ justifyContent: 'center' }}
                      >
                        <Box
                          width={46}
                          flex={1}
                          backgroundColor="errorSoft"
                          alignItems="center"
                          justifyContent="center"
                          style={{ borderRadius: 14 }}
                        >
                          <TrashIcon size={18} color={theme.colors.error} weight="bold" />
                        </Box>
                      </Touchable>
                    </Box>
                  )}
                >
                  <Touchable
                    onPress={() => handleToggle(vit.id, vit.name)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isTaken }}
                    accessibilityLabel={vit.name}
                  >
                    <Box
                      flexDirection="row"
                      alignItems="center"
                      paddingVertical="s"
                      paddingHorizontal="m"
                      style={{
                        // Opaque: the swipe actions sit behind this row and show through a translucent fill
                        backgroundColor: isTaken ? theme.colors[FEATURES.vitamins.soft] : theme.colors.surfaceElevated,
                      }}
                    >
                      <Box
                        width={26}
                        height={26}
                        borderRadius="full"
                        borderWidth={2}
                        alignItems="center"
                        justifyContent="center"
                        marginRight="m"
                        style={{
                          borderColor: isTaken ? theme.colors[FEATURES.vitamins.color] : theme.colors.textMuted,
                          backgroundColor: isTaken ? theme.colors[FEATURES.vitamins.color] : theme.colors.transparent,
                        }}
                      >
                        {isTaken && <CheckIcon size={16} color={theme.colors.textInverse} weight="bold" />}
                      </Box>
                      <Text
                        variant="body"
                        color={isTaken ? 'textPrimary' : 'textSecondary'}
                        textDecorationLine={isTaken ? 'line-through' : 'none'}
                        flex={1}
                      >
                        {vit.name}
                      </Text>
                    </Box>
                  </Touchable>
                </Swipeable>
              </Box>
            );
          })
        )}
      </Box>

      <Touchable
        onPress={() => router.push('/(modals)/reminders')}
        accessibilityRole="button"
        accessibilityLabel="Open vitamin notification settings"
      >
        <Box
          flexDirection="row"
          alignItems="center"
          padding="m"
          borderRadius="m"
          backgroundColor="primaryLight"
          marginBottom="m"
        >
          <BellIcon size={19} color={theme.colors.primary} weight="fill" />
          <Box flex={1} marginLeft="s">
            <Text variant="label" color="textPrimary">Vitamin notifications</Text>
            <Text variant="caption" color="textSecondary" marginTop="xs">
              Set reminder times and quiet hours
            </Text>
          </Box>
          <CaretRightIcon size={17} color={theme.colors.primary} weight="bold" />
        </Box>
      </Touchable>

      {/* Add Custom Vitamin */}
      {customVitamins.length < 15 && (
        <Box
          flexDirection="row"
          alignItems="center"
          gap="s"
          paddingTop="s"
          borderTopWidth={1}
          borderColor="border"
        >
          <Box
            flex={2}
            borderWidth={1}
            borderColor="border"
            paddingHorizontal="m"
            backgroundColor="surfaceFrosted"
            style={{ borderRadius: 12 }}
          >
            <TextInput
              style={{
                ...TYPE_SCALE.bodySmall,
                color: theme.colors.textPrimary,
                paddingVertical: 8,
              }}
              placeholder="Add custom vitamin (e.g. B12)"
              placeholderTextColor={theme.colors.textMuted}
              value={newVitaminName}
              onChangeText={setNewVitaminName}
              maxLength={30}
            />
          </Box>
          <Box flex={1}>
            <Button
              title="+ Add"
              onPress={handleAddCustom}
              variant="primary"
              size="sm"
              disabled={!newVitaminName.trim()}
              fullWidth
            />
          </Box>
        </Box>
      )}

      {/* Edit Vitamin Modal */}
      <Modal
        visible={editingVitamin !== null}
        transparent
        animationType="fade"
        onRequestClose={closeEditModal}
      >
        <Box flex={1} backgroundColor="overlay" justifyContent="center" alignItems="center" padding="m">
          <Card
            variant="elevated"
            style={{ width: '100%', maxWidth: 360, borderRadius: 24, padding: 20 }}
          >
            <Box flexDirection="row" justifyContent="space-between" alignItems="center" marginBottom="m">
              <Text variant="h3">Edit Vitamin</Text>
              <CloseButton
                onPress={closeEditModal}
                accessibilityLabel="Close edit vitamin modal"
              />
            </Box>

            <Box
              borderWidth={1}
              borderColor="border"
              paddingHorizontal="m"
              backgroundColor="surfaceFrosted"
              marginBottom="m"
              style={{ borderRadius: 12 }}
            >
              <TextInput
                style={{
                  ...TYPE_SCALE.body,
                  color: theme.colors.textPrimary,
                  paddingVertical: 10,
                }}
                placeholder="Vitamin name"
                placeholderTextColor={theme.colors.textMuted}
                value={editVitaminName}
                onChangeText={setEditVitaminName}
                maxLength={30}
                autoFocus
              />
            </Box>

            <Box flexDirection="row" gap="s">
              <Box flex={1}>
                <Button
                  title="Cancel"
                  onPress={closeEditModal}
                  variant="outline"
                  size="sm"
                  fullWidth
                />
              </Box>
              <Box flex={1}>
                <Button
                  title="Save"
                  onPress={handleSaveEdit}
                  variant="primary"
                  size="sm"
                  disabled={!editVitaminName.trim()}
                  fullWidth
                />
              </Box>
            </Box>
          </Card>
        </Box>
      </Modal>
    </Card>
  );
}
