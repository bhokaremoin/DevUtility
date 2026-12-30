import React, {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {FlatList, StyleSheet, Text, TextInput, View} from 'react-native';
import {ThemedTextInput} from '../../shared/ThemedTextInput';
import {useSnippets} from './useSnippets';
import {useListNavigation} from '../../shared/useListNavigation';
import {Snippet, ScreenHandle} from '../../shared/types';
import {AddSnippetModal} from './AddSnippetModal';
import {SnippetRow} from './SnippetRow';
import {SnippetDetailView} from './SnippetDetailView';
import {colors, spacing, typography} from '../../shared/theme';

export const SnippetsScreen = forwardRef<ScreenHandle>(
  function SnippetsScreen(_props, ref) {
    const {
      snippets,
      searchQuery,
      setSearchQuery,
      copiedId,
      addSnippet,
      removeSnippet,
      copySnippet,
      updateSnippetContent,
    } = useSnippets();
    const [modalVisible, setModalVisible] = useState(false);
    const searchInputRef = useRef<TextInput>(null);
    const addDialogTitleRef = useRef<TextInput>(null);
    const {
      selectedId,
      setSelectedId,
      selectedItem: selectedSnippet,
      flatListRef,
      isDetailFocused,
      navigate,
      onViewableItemsChanged,
      viewabilityConfig,
    } = useListNavigation(snippets);

    useImperativeHandle(
      ref,
      () => ({
        copySelected: () => {
          if (selectedSnippet) {
            copySnippet(selectedSnippet);
          }
        },
        searchText: () => searchQuery,
        isAddDialogOpen: () => modalVisible,
        closeAddDialog: () => setModalVisible(false),
        clearSearch: () => setSearchQuery(''),
        focusSearch: () => {
          searchInputRef.current?.focus();
        },
        focusAddDialog: () => {
          addDialogTitleRef.current?.focus();
        },
        openAddModal: () => setModalVisible(true),
        navigateUp: () => navigate(-1),
        navigateDown: () => navigate(1),
      }),
      [
        selectedSnippet,
        searchQuery,
        modalVisible,
        copySnippet,
        setSearchQuery,
        navigate,
      ],
    );

    useEffect(() => {
      const timer = setTimeout(() => searchInputRef.current?.focus(), 100);
      return () => clearTimeout(timer);
    }, []);

    const renderItem = useCallback(
      ({item, index}: {item: Snippet; index: number}) => (
        <SnippetRow
          snippet={item}
          testIDPrefix={`snippets.row.${index}`}
          isSelected={selectedId === item.id}
          isCopied={copiedId === item.id}
          onSelect={setSelectedId}
          onCopy={copySnippet}
        />
      ),
      [selectedId, setSelectedId, copiedId, copySnippet],
    );

    const keyExtractor = useCallback((item: Snippet) => item.id, []);

    return (
      <View style={styles.container}>
        {/* A press on a dialog button also reaches the text editor behind it, which then takes the
            release, so the button never sees a whole click. */}
        <View style={styles.behindDialog} pointerEvents={modalVisible ? 'none' : 'auto'}>
          <View style={styles.searchContainer}>
            <ThemedTextInput
              testID="snippets.search"
              ref={searchInputRef}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search by title, description, or tag…"
              accessibilityRole="search"
              accessibilityLabel="Search snippets"
              keyDownEvents={[{key: 'ArrowDown'}, {key: 'ArrowUp'}]}
              onKeyDown={({nativeEvent}: any) => {
                if (nativeEvent.key === 'ArrowDown') {
                  navigate(1);
                } else if (nativeEvent.key === 'ArrowUp') {
                  navigate(-1);
                }
              }}
            />
          </View>

          {snippets.length === 0 ? (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>{'</>'}</Text>
              <Text
                testID="snippets.emptyState.title"
                accessible
                style={styles.emptyTitle}>
                {searchQuery.trim() ? 'No matching snippets' : 'No snippets yet'}
              </Text>
              <Text style={styles.emptySubtitle}>
                {searchQuery.trim()
                  ? 'Try a different search term'
                  : 'Click "+ Add" to save your first snippet'}
              </Text>
            </View>
          ) : (
            <View style={styles.splitPane}>
              <View style={styles.masterPane}>
                <FlatList
                  ref={flatListRef}
                  data={snippets}
                  renderItem={renderItem}
                  keyExtractor={keyExtractor}
                  contentContainerStyle={styles.masterList}
                  ItemSeparatorComponent={Separator}
                  showsVerticalScrollIndicator={false}
                  onViewableItemsChanged={onViewableItemsChanged}
                  viewabilityConfig={viewabilityConfig}
                  onScrollToIndexFailed={({index}) => {
                    flatListRef.current?.scrollToOffset({
                      offset: index * 60,
                      animated: false,
                    });
                  }}
                />
              </View>
              <View style={styles.detailPane}>
                {selectedSnippet ? (
                  <SnippetDetailView
                    snippet={selectedSnippet}
                    isCopied={copiedId === selectedSnippet.id}
                    onCopy={copySnippet}
                    onDelete={removeSnippet}
                    onUpdate={updateSnippetContent}
                    onEditorFocusChange={focused => {
                      isDetailFocused.current = focused;
                    }}
                  />
                ) : (
                  <DetailPlaceholder />
                )}
              </View>
            </View>
          )}
        </View>

        {modalVisible && (
          <AddSnippetModal
            visible={modalVisible}
            titleInputRef={addDialogTitleRef}
            onClose={() => setModalVisible(false)}
            onSave={addSnippet}
          />
        )}
      </View>
    );
  },
);

function Separator() {
  return <View style={styles.separator} />;
}

function DetailPlaceholder() {
  return (
    <View style={styles.detailPlaceholder}>
      <Text style={styles.detailPlaceholderText}>
        Select a snippet to view its contents
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  behindDialog: {
    flex: 1,
  },
  searchContainer: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.bg.header,
    borderBottomWidth: 1,
    borderBottomColor: colors.border.default,
  },
  splitPane: {
    flex: 1,
    flexDirection: 'row',
  },
  masterPane: {
    flex: 0.35,
    backgroundColor: colors.bg.sidebar,
    borderRightWidth: 1,
    borderRightColor: colors.border.default,
  },
  detailPane: {
    flex: 0.65,
  },
  masterList: {
    paddingVertical: spacing.sm,
  },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border.default,
    marginHorizontal: spacing.lg,
  },
  detailPlaceholder: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },
  detailPlaceholderText: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingBottom: spacing.huge,
  },
  emptyIcon: {
    fontSize: 40,
    marginBottom: spacing.lg,
    color: colors.text.tertiary,
    fontWeight: '700',
  },
  emptyTitle: {
    ...typography.heading,
    color: colors.text.secondary,
    marginBottom: spacing.xs + spacing.xxs,
  },
  emptySubtitle: {
    ...typography.caption,
    color: colors.text.tertiary,
  },
});
