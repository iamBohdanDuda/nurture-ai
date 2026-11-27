import React, { useMemo, useState } from 'react';
import { ScrollView } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@shopify/restyle';
import { FileTextIcon, ScalesIcon, ShieldCheckIcon, WarningCircleIcon, XIcon } from 'phosphor-react-native';
import { Box, Card, Text } from '@/theme/restyleComponents';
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

  const renderDocIcon = () => {
    switch (activeDoc) {
      case 'privacy':
        return <ShieldCheckIcon size={20} color={theme.colors.secondary} weight="fill" />;
      case 'disclaimer':
        return <WarningCircleIcon size={20} color={theme.colors.warning} weight="fill" />;
      case 'licenses':
        return <FileTextIcon size={20} color={theme.colors.accent} weight="fill" />;
      default:
        return <ScalesIcon size={20} color={theme.colors.primary} weight="fill" />;
    }
  };

  return (
    <Box flex={1} backgroundColor="mainBackground" style={{ paddingTop: insets.top }}>
      {/* Header */}
      <Box
        flexDirection="row"
        alignItems="center"
        justifyContent="space-between"
        paddingHorizontal="m"
        paddingVertical="m"
        backgroundColor="surfaceElevated"
        borderBottomWidth={1}
        borderBottomColor="border"
      >
        <Box flexDirection="row" alignItems="center" gap="s">
          {renderDocIcon()}
          <Text variant="h3" color="textPrimary" fontFamily="Inter_700Bold">
            {document.title}
          </Text>
        </Box>
        <Touchable onPress={() => router.back()} accessibilityLabel="Close legal document">
          <Box
            width={34}
            height={34}
            borderRadius="full"
            backgroundColor="warmSurfaceSoft"
            alignItems="center"
            justifyContent="center"
            borderWidth={1}
            borderColor="border"
          >
            <XIcon size={18} color={theme.colors.textPrimary} weight="bold" />
          </Box>
        </Touchable>
      </Box>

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
                  fontFamily="Inter_600SemiBold"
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
          <Text variant="bodySmall" color="textSecondary" style={{ lineHeight: 20 }}>
            {document.summary}
          </Text>
        </Card>

        {document.sections.map((section) => (
          <Card key={section.heading} variant="elevated" padding="m" marginBottom="s">
            <Text variant="h3" color="textPrimary" marginBottom="xs" style={{ fontSize: 16 }}>
              {section.heading}
            </Text>
            <Text variant="bodySmall" color="textSecondary" style={{ lineHeight: 21 }}>
              {section.body}
            </Text>
          </Card>
        ))}
      </ScrollView>
    </Box>
  );
}
