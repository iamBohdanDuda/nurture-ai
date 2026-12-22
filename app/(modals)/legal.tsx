import React, { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { FileTextIcon, ScalesIcon, ShieldCheckIcon, WarningCircleIcon } from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
import { ModalHeader } from '@/components/layout/ModalHeader';
import { Touchable } from '@/components/primitives/Touchable';
import { type Theme } from '@/theme/theme';
import { LEGAL_DOCUMENTS, type LegalDocumentKey } from '@/content/legalDocuments';

const DOC_TABS: { key: LegalDocumentKey; label: string }[] = [
  { key: 'terms', label: 'Terms' },
  { key: 'privacy', label: 'Privacy' },
  { key: 'disclaimer', label: 'Medical' },
  { key: 'licenses', label: 'Licenses' },
];

export default function LegalDocumentScreen() {
  const theme = useTheme<Theme>();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ doc?: string }>();

  const initialDoc = useMemo<LegalDocumentKey>(() => {
    const d = params.doc;
    if (d === 'terms' || d === 'privacy' || d === 'disclaimer' || d === 'licenses') {
      return d;
    }
    return 'privacy';
  }, [params.doc]);

  const [activeDoc, setActiveDoc] = useState<LegalDocumentKey>(initialDoc);
  const document = LEGAL_DOCUMENTS[activeDoc];

  const docIcon =
    activeDoc === 'privacy'
      ? ShieldCheckIcon
      : activeDoc === 'disclaimer'
        ? WarningCircleIcon
        : activeDoc === 'licenses'
          ? FileTextIcon
          : ScalesIcon;
  const docIconColor =
    activeDoc === 'privacy'
      ? theme.colors.secondary
      : activeDoc === 'disclaimer'
        ? theme.colors.warning
        : activeDoc === 'licenses'
          ? theme.colors.accent
          : theme.colors.primary;

  return (
    <Box flex={1} backgroundColor="mainBackground">
      <ModalHeader
        title={document.title}
        icon={docIcon}
        iconColor={docIconColor}
        onClose={() => router.back()}
        closeLabel="Close legal document"
      />

      {/* Document Switcher Tabs */}
      <Box
        flexDirection="row"
        paddingHorizontal="m"
        paddingVertical="s"
        gap="xs"
        backgroundColor="surfaceElevated"
        borderBottomWidth={1}
        borderBottomColor="border"
      >
        {DOC_TABS.map((tab) => {
          const isActive = tab.key === activeDoc;
          return (
            <Touchable
              key={tab.key}
              onPress={() => setActiveDoc(tab.key)}
              style={{ flex: 1 }}
            >
              <Box
                paddingVertical="xs"
                borderRadius="full"
                alignItems="center"
                backgroundColor={isActive ? 'primary' : 'warmSurfaceSoft'}
                borderWidth={1}
                borderColor={isActive ? 'primary' : 'border'}
              >
                <Text
                  variant="caption"
                  weight="semibold"
                  color={isActive ? 'textInverse' : 'textSecondary'}
                >
                  {tab.label}
                </Text>
              </Box>
            </Touchable>
          );
        })}
      </Box>

      <ScrollView
        contentContainerStyle={{
          padding: 16,
          paddingBottom: Math.max(insets.bottom + 24, 32),
        }}
        showsVerticalScrollIndicator={false}
      >
        <Card variant="elevated" padding="m" marginBottom="m">
          <Text variant="caption" color="textMuted" marginBottom="xs">
            Last Updated: {document.lastUpdated}
          </Text>
          <Text variant="bodySmall" color="textSecondary">
            {document.summary}
          </Text>
        </Card>

        {document.sections.map((section) => (
          <Card key={section.heading} variant="elevated" padding="m" marginBottom="s">
            <Text variant="body" weight="semibold" color="textPrimary" marginBottom="xs">
              {section.heading}
            </Text>
            <Text variant="bodySmall" color="textSecondary">
              {section.body}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </Box>
  );
}
